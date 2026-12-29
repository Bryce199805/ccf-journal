package repository

import (
	"ccf-directory/internal/model"
	"database/sql"
	"errors"
)

type NoteRepo struct {
	db *sql.DB
}

func NewNoteRepo(db *sql.DB) *NoteRepo {
	return &NoteRepo{db: db}
}

// Upsert creates or updates a note for a given identity (device_id or user_id)
func (r *NoteRepo) Upsert(deviceID string, userID *int, entryID int, content string) error {
	return r.Save(deviceID, userID, entryID, content, nil)
}

var ErrStaleNote = errors.New("note has changed")

// Save accepts an optional base value for clients that restore drafts. Compare
// and write in the same transaction. A retry of a completed write is harmless.
func (r *NoteRepo) Save(deviceID string, userID *int, entryID int, content string, base *string) error {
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
	where := " WHERE entry_id=? AND " + ownerPredicate("notes", userID)
	if base != nil {
		var current string
		err = tx.QueryRow("SELECT content FROM notes"+where, entryID, owner).Scan(&current)
		if err != nil && err != sql.ErrNoRows {
			return err
		}
		if current != *base && current != content {
			return ErrStaleNote
		}
	}
	if content == "" {
		_, err = tx.Exec("DELETE FROM notes"+where, entryID, owner)
	} else {
		_, err = tx.Exec(`INSERT INTO notes (device_id,user_id,entry_id,content,updated_at)
			VALUES (?,?,?,?,CURRENT_TIMESTAMP)
			ON CONFLICT DO UPDATE SET content=excluded.content, updated_at=CURRENT_TIMESTAMP`,
			deviceID, userID, entryID, content)
	}
	if err != nil {
		return err
	}
	return tx.Commit()
}

func (r *NoteRepo) Delete(deviceID string, userID *int, entryID int) error {
	return r.Save(deviceID, userID, entryID, "", nil)
}

func (r *NoteRepo) ListByDeviceID(deviceID string) ([]model.NoteItem, error) {
	rows, err := r.db.Query(
		`SELECT n.entry_id, e.ccf_abbr, e.ccf_full, e.ccf_level, n.content, n.updated_at
		 FROM notes n JOIN entries e ON n.entry_id = e.id
		 WHERE n.device_id = ? AND n.user_id IS NULL
		 ORDER BY n.updated_at DESC`,
		deviceID,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var items []model.NoteItem
	for rows.Next() {
		var item model.NoteItem
		if err := rows.Scan(&item.EntryID, &item.CCFAbbr, &item.CCFFull, &item.CCFLevel, &item.Content, &item.UpdatedAt); err != nil {
			return nil, err
		}
		items = append(items, item)
	}
	return items, nil
}

func (r *NoteRepo) ListByUserID(userID int) ([]model.NoteItem, error) {
	rows, err := r.db.Query(
		`SELECT n.entry_id, e.ccf_abbr, e.ccf_full, e.ccf_level, n.content, n.updated_at
		 FROM notes n JOIN entries e ON n.entry_id = e.id
		 WHERE n.user_id = ?
		 ORDER BY n.updated_at DESC`,
		userID,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var items []model.NoteItem
	for rows.Next() {
		var item model.NoteItem
		if err := rows.Scan(&item.EntryID, &item.CCFAbbr, &item.CCFFull, &item.CCFLevel, &item.Content, &item.UpdatedAt); err != nil {
			return nil, err
		}
		items = append(items, item)
	}
	return items, nil
}

// GetNote returns note content for a specific entry+identity
func (r *NoteRepo) GetNote(deviceID string, userID *int, entryID int) (string, error) {
	var content string
	var err error
	if userID != nil {
		err = r.db.QueryRow(
			"SELECT content FROM notes WHERE user_id = ? AND entry_id = ?",
			*userID, entryID,
		).Scan(&content)
	} else {
		err = r.db.QueryRow(
			"SELECT content FROM notes WHERE device_id = ? AND user_id IS NULL AND entry_id = ?",
			deviceID, entryID,
		).Scan(&content)
	}
	if err == sql.ErrNoRows {
		return "", nil
	}
	return content, err
}

// GetNotesForEntries returns notes map for multiple entries (for list view)
func (r *NoteRepo) GetNotesForEntries(deviceID string, userID *int, entryIDs []int) (map[int]string, error) {
	if len(entryIDs) == 0 {
		return map[int]string{}, nil
	}

	placeholders := make([]string, len(entryIDs))
	args := make([]interface{}, len(entryIDs))
	for i, id := range entryIDs {
		placeholders[i] = "?"
		args[i] = id
	}

	query := `SELECT entry_id, content FROM notes WHERE entry_id IN (` +
		joinNotePlaceholders(placeholders) + `) AND `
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

	result := make(map[int]string)
	for rows.Next() {
		var entryID int
		var content string
		if err := rows.Scan(&entryID, &content); err != nil {
			return nil, err
		}
		result[entryID] = content
	}
	return result, nil
}

func joinNotePlaceholders(p []string) string {
	result := ""
	for i, s := range p {
		if i > 0 {
			result += ","
		}
		result += s
	}
	return result
}
