package repository

import (
	"database/sql"
	"encoding/json"
	"errors"
	"slices"
)

type FavoriteRepo struct {
	db *sql.DB
}

func NewFavoriteRepo(db *sql.DB) *FavoriteRepo {
	return &FavoriteRepo{db: db}
}

var ErrStaleTag = errors.New("tag no longer exists")

// Validate and write in the same transaction so a rename cannot interleave.
func (r *FavoriteRepo) writeTags(userID *int, tags []string, write func(*sql.Tx, string) error) error {
	if tags == nil {
		tags = []string{}
	}
	encoded, err := json.Marshal(tags)
	if err != nil {
		return err
	}
	tx, err := r.db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if userID != nil && len(tags) > 0 {
		var invalid bool
		err = tx.QueryRow(`SELECT EXISTS(SELECT 1 FROM json_each(?) tag WHERE NOT EXISTS
   (SELECT 1 FROM user_tags t WHERE t.user_id=? AND t.name=tag.value))`, string(encoded), *userID).Scan(&invalid)
		if err != nil {
			return err
		}
		if invalid {
			return ErrStaleTag
		}
	}
	if err := write(tx, string(encoded)); err != nil {
		return err
	}
	return tx.Commit()
}

func (r *FavoriteRepo) Add(deviceID string, userID *int, entryID int, tags []string) error {
	return r.writeTags(userID, tags, func(tx *sql.Tx, tagsJSON string) error {
		if userID != nil {
			_, err := tx.Exec(
				"INSERT OR IGNORE INTO favorites (device_id, user_id, entry_id, tags) VALUES (?, ?, ?, ?)",
				accountDeviceID(*userID), *userID, entryID, tagsJSON,
			)
			return err
		}
		_, err := tx.Exec(
			"INSERT OR IGNORE INTO favorites (device_id, entry_id, tags) VALUES (?, ?, ?)",
			deviceID, entryID, tagsJSON,
		)
		return err
	})
}

// Check the labels seen in the confirmation dialog in the same transaction
// as the delete. Do not silently discard a concurrent edit from another tab.
func (r *FavoriteRepo) Remove(deviceID string, userID *int, entryID int, expected []string) error {
	tx, err := r.db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	var owner any = deviceID
	if userID != nil {
		owner = *userID
	}
	var id int
	var encoded string
	err = tx.QueryRow("SELECT id,tags FROM favorites f WHERE f.entry_id=? AND "+ownerPredicate("f", userID), entryID, owner).Scan(&id, &encoded)
	if err == sql.ErrNoRows {
		return nil
	}
	if err != nil {
		return err
	}
	var actual []string
	if err := json.Unmarshal([]byte(encoded), &actual); err != nil {
		return err
	}
	if !slices.Equal(actual, expected) {
		return ErrStaleTag
	}
	if _, err := tx.Exec("DELETE FROM favorites WHERE id=?", id); err != nil {
		return err
	}
	return tx.Commit()
}

func (r *FavoriteRepo) ListEntryIDs(deviceID string, userID *int) ([]int, error) {
	var query string
	var args []interface{}
	if userID != nil {
		query = "SELECT entry_id FROM favorites WHERE user_id = ? ORDER BY created_at DESC"
		args = []interface{}{*userID}
	} else {
		query = "SELECT entry_id FROM favorites WHERE device_id = ? AND user_id IS NULL ORDER BY created_at DESC"
		args = []interface{}{deviceID}
	}

	rows, err := r.db.Query(query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var ids []int
	for rows.Next() {
		var id int
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		ids = append(ids, id)
	}
	return ids, nil
}

func (r *FavoriteRepo) IsFavorite(deviceID string, userID *int, entryID int) (bool, error) {
	var count int
	var err error
	if userID != nil {
		err = r.db.QueryRow(
			"SELECT COUNT(*) FROM favorites WHERE user_id = ? AND entry_id = ?",
			*userID, entryID,
		).Scan(&count)
	} else {
		err = r.db.QueryRow(
			"SELECT COUNT(*) FROM favorites WHERE device_id = ? AND user_id IS NULL AND entry_id = ?",
			deviceID, entryID,
		).Scan(&count)
	}
	return count > 0, err
}

// GetTags returns the tags for a favorite entry
func (r *FavoriteRepo) GetTags(deviceID string, userID *int, entryID int) ([]string, error) {
	var tagsJSON string
	var err error
	if userID != nil {
		err = r.db.QueryRow(
			"SELECT tags FROM favorites WHERE user_id = ? AND entry_id = ?",
			*userID, entryID,
		).Scan(&tagsJSON)
	} else {
		err = r.db.QueryRow(
			"SELECT tags FROM favorites WHERE device_id = ? AND user_id IS NULL AND entry_id = ?",
			deviceID, entryID,
		).Scan(&tagsJSON)
	}
	if err == sql.ErrNoRows {
		return []string{}, nil
	}
	if err != nil {
		return nil, err
	}
	var tags []string
	json.Unmarshal([]byte(tagsJSON), &tags)
	return tags, nil
}

// UpdateTags updates the tags for a favorite entry
func (r *FavoriteRepo) UpdateTags(deviceID string, userID *int, entryID int, tags []string) error {
	return r.writeTags(userID, tags, func(tx *sql.Tx, tagsJSON string) error {
		query := "UPDATE favorites SET tags = ? WHERE device_id = ? AND user_id IS NULL AND entry_id = ?"
		var owner interface{} = deviceID
		if userID != nil {
			query = "UPDATE favorites SET tags = ? WHERE user_id = ? AND entry_id = ?"
			owner = *userID
		}
		result, err := tx.Exec(query, tagsJSON, owner, entryID)
		if err != nil {
			return err
		}
		count, err := result.RowsAffected()
		if err == nil && count == 0 {
			return sql.ErrNoRows
		}
		return err
	})
}

// GetTagsForEntries returns tags map for multiple entries (for list view)
func (r *FavoriteRepo) GetTagsForEntries(deviceID string, userID *int, entryIDs []int) (map[int][]string, error) {
	if len(entryIDs) == 0 {
		return map[int][]string{}, nil
	}

	placeholders := make([]string, len(entryIDs))
	args := make([]interface{}, len(entryIDs))
	for i, id := range entryIDs {
		placeholders[i] = "?"
		args[i] = id
	}

	query := `SELECT entry_id, tags FROM favorites WHERE entry_id IN (` +
		joinFavPlaceholders(placeholders) + `) AND `
	if userID != nil {
		query += `user_id = ?`
		args = append(args, *userID)
	} else {
		query += `device_id = ? AND user_id IS NULL`
		args = append(args, deviceID)
	}

	rows, err := r.db.Query(query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	result := make(map[int][]string)
	for rows.Next() {
		var entryID int
		var tagsJSON string
		if err := rows.Scan(&entryID, &tagsJSON); err != nil {
			return nil, err
		}
		var tags []string
		json.Unmarshal([]byte(tagsJSON), &tags)
		result[entryID] = tags
	}
	return result, nil
}

func joinFavPlaceholders(p []string) string {
	result := ""
	for i, s := range p {
		if i > 0 {
			result += ","
		}
		result += s
	}
	return result
}

func (r *FavoriteRepo) UpdateSubmission(deviceID string, userID *int, entryID int, status string) error {
	// A favorite is required to start tracking. Existing progress can still be
	// updated or cleared after removal. Empty statuses do not occupy a row.
	tx, err := r.db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	var owner any = deviceID
	if userID != nil {
		owner = *userID
		deviceID = accountDeviceID(*userID)
	}
	var allowed bool
	err = tx.QueryRow(`SELECT EXISTS(SELECT 1 FROM entries e WHERE e.id=? AND e.type='journal'
		AND (EXISTS (SELECT 1 FROM favorites f WHERE f.entry_id=e.id AND `+ownerPredicate("f", userID)+`)
		  OR EXISTS (SELECT 1 FROM submissions s WHERE s.entry_id=e.id AND `+ownerPredicate("s", userID)+`)))`, entryID, owner, owner).Scan(&allowed)
	if err != nil {
		return err
	}
	if !allowed {
		return sql.ErrNoRows
	}
	if status == "" {
		_, err = tx.Exec("DELETE FROM submissions WHERE entry_id=? AND "+ownerPredicate("submissions", userID), entryID, owner)
	} else {
		_, err = tx.Exec(`INSERT INTO submissions(device_id,user_id,entry_id,status) VALUES (?,?,?,?)
			ON CONFLICT DO UPDATE SET status=excluded.status`, deviceID, userID, entryID, status)
	}
	if err != nil {
		return err
	}
	return tx.Commit()
}
