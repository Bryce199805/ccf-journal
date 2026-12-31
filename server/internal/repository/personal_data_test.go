package repository

import (
	"ccf-directory/internal/model"
	"database/sql"
	"os"
	"slices"
	"testing"

	dbpkg "ccf-directory/db"
	_ "github.com/mattn/go-sqlite3"
)

func TestPersonalDataUpgradeAndMerge(t *testing.T) {
	db, err := sql.Open("sqlite3", ":memory:?_foreign_keys=on")
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	db.SetMaxOpenConns(1)
	schema, err := os.ReadFile("../../db/schema.sql")
	if err != nil {
		t.Fatal(err)
	}
	exec := func(query string) {
		t.Helper()
		if _, err := db.Exec(query); err != nil {
			t.Fatal(err)
		}
	}
	count := func(query string, want int) {
		t.Helper()
		var n int
		if err := db.QueryRow(query).Scan(&n); err != nil || n != want {
			t.Fatalf("%s: got %d, want %d (%v)", query, n, want, err)
		}
	}
	exec(string(schema))
	exec(`INSERT INTO entries(type,ccf_domain,ccf_level,ccf_abbr,ccf_full) VALUES ('journal','','','','one'),('journal','','','','two');
		INSERT INTO users(username,password_hash) VALUES ('owner','hash');
		ALTER TABLE favorites ADD COLUMN user_id INTEGER;
		ALTER TABLE favorites ADD COLUMN tags TEXT NOT NULL DEFAULT '[]';
		INSERT INTO favorites(device_id,user_id,entry_id,tags) VALUES ('user:1',1,1,'["keep"]');
		INSERT INTO notes(device_id,user_id,entry_id,content) VALUES ('user:1',1,1,'owned')`)
	// Interrupt the migration after its first table rebuild and verify rollback.
	exec("CREATE TABLE notes_v1 (id INTEGER)")
	if err := dbpkg.Migrate(db, string(schema)); err == nil {
		t.Fatal("expected migration to roll back")
	}
	count("PRAGMA user_version", 0)
	count("SELECT count(*) FROM favorites WHERE id=1 AND user_id=1", 1)
	exec("DROP TABLE notes_v1")
	if err := dbpkg.Migrate(db, string(schema)); err != nil {
		t.Fatal(err)
	}
	if err := dbpkg.Migrate(db, "invalid if migration runs twice"); err != nil {
		t.Fatal(err)
	}
	count("PRAGMA user_version", 7)

	notes, tags := NewNoteRepo(db), NewTagRepo(db)
	if err := notes.Upsert("user:1", nil, 1, "guest"); err != nil {
		t.Fatal(err)
	}
	count("SELECT count(*) FROM notes WHERE user_id=1 AND content='owned'", 1)
	base := ""
	if err := notes.Save("user:1", nil, 1, "new", &base); err != ErrStaleNote {
		t.Fatalf("expected conflict: %v", err)
	}
	if err := notes.Save("user:1", nil, 1, "guest", &base); err != nil {
		t.Fatalf("retry: %v", err)
	}
	base = "guest"
	account := 1
	if err := notes.Save("user:1", &account, 1, "", &base); err != ErrStaleNote {
		t.Fatalf("stale delete: %v", err)
	}
	if err := notes.Save("user:1", nil, 1, "revised", &base); err != nil {
		t.Fatal(err)
	}
	count("SELECT count(*) FROM notes WHERE user_id IS NULL AND content='revised'", 1)
	count("SELECT count(*) FROM notes WHERE user_id=1 AND content='owned'", 1)
	guestTags, err := tags.AggregateTagsFromFavorites("user:1")
	if err != nil || len(guestTags) != 0 {
		t.Fatalf("guest tags: %v, %v", guestTags, err)
	}

	exec(`INSERT INTO favorites(device_id,entry_id,tags) VALUES ('device',2,'["A_%"]');
		INSERT INTO notes(device_id,entry_id,content) VALUES ('device',2,'draft');
		CREATE TRIGGER fail_note BEFORE UPDATE ON notes BEGIN SELECT RAISE(ABORT,'test'); END`)
	users := NewUserRepo(db)
	if err := users.MergeDeviceData("device", 1); err == nil {
		t.Fatal("expected failure")
	}
	count("SELECT count(*) FROM favorites WHERE device_id='device' AND user_id IS NULL", 1)
	count("SELECT count(*) FROM user_tags", 0)
	exec("DROP TRIGGER fail_note")
	for i := 0; i < 2; i++ {
		if err := users.MergeDeviceData("device", 1); err != nil {
			t.Fatal(err)
		}
	}
	count("SELECT count(*) FROM notes WHERE user_id=1 AND content='draft'", 1)
	if err := tags.Delete(1, 1); err != ErrTagInUse {
		t.Fatalf("delete in-use tag: %v", err)
	}
	if _, err := tags.Update(1, 1, "renamed", "blue"); err != nil {
		t.Fatal(err)
	}
	count(`SELECT count(*) FROM favorites WHERE user_id=1 AND tags='["renamed"]'`, 1)
	count(`SELECT count(*) FROM favorites WHERE user_id=1 AND tags='["keep"]'`, 1)
	owner := 1
	if err := NewFavoriteRepo(db).UpdateTags("device", &owner, 2, []string{"A_%"}); err != ErrStaleTag {
		t.Fatalf("stale update: %v", err)
	}
	count(`SELECT count(*) FROM favorites WHERE user_id=1 AND tags='["renamed"]'`, 1)
	if err := notes.Upsert("device", &owner, 2, ""); err != nil {
		t.Fatal(err)
	}
	count("SELECT count(*) FROM notes WHERE user_id=1 AND entry_id=2", 0)
	exec(`INSERT INTO notes(device_id,user_id,entry_id,content) VALUES ('user:1',1,2,''),('device',NULL,2,'new draft')`)
	if err := users.MergeDeviceData("device", owner); err != nil {
		t.Fatal(err)
	}
	count("SELECT count(*) FROM notes WHERE user_id=1 AND entry_id=2 AND content='new draft'", 1)
	exec("DELETE FROM favorites WHERE entry_id=2")
	if err := tags.Delete(1, 1); err != nil {
		t.Fatal(err)
	}
}

func TestSubmissionScopeAndMerge(t *testing.T) {
	database, err := sql.Open("sqlite3", ":memory:")
	if err != nil {
		t.Fatal(err)
	}
	defer database.Close()
	schema, err := os.ReadFile("../../db/schema.sql")
	if err != nil {
		t.Fatal(err)
	}
	if err := dbpkg.Migrate(database, string(schema)); err != nil {
		t.Fatal(err)
	}
	if _, err := database.Exec(`INSERT INTO entries(type,ccf_domain,ccf_level,ccf_abbr,ccf_full) VALUES ('journal','','','','one'),('conference','','','','conf');
 INSERT INTO users(username,password_hash) VALUES ('owner','hash');
 INSERT INTO favorites(device_id,user_id,entry_id) VALUES ('user:1',1,1),('guest',NULL,1),('guest',NULL,2)`); err != nil {
		t.Fatal(err)
	}
	f := NewFavoriteRepo(database)
	if err := f.UpdateSubmission("other", nil, 1, "已投稿"); err != sql.ErrNoRows {
		t.Fatal(err)
	}
	if err := f.UpdateSubmission("guest", nil, 2, "已投稿"); err != sql.ErrNoRows {
		t.Fatal(err)
	}
	if err := f.UpdateSubmission("guest", nil, 1, "已投稿"); err != nil {
		t.Fatal(err)
	}
	owner := 1
	check := func(user *int, n int) {
		t.Helper()
		items, count, err := NewEntryRepo(database).List(&model.ListQuery{DeviceID: "guest", UserID: user, Favorites: true, Status: "已投稿", Page: 1, PerPage: 10})
		if err != nil || len(items) != n || count != int64(n) || n > 0 && items[0].SubmissionStatus != "已投稿" {
			t.Fatalf("scope: %v %d %v", items, count, err)
		}
	}
	check(&owner, 0)
	check(nil, 1)
	if err := NewUserRepo(database).MergeDeviceData("guest", owner); err != nil {
		t.Fatal(err)
	}
	check(nil, 0)
	check(&owner, 1)
	if err := f.UpdateSubmission("guest", &owner, 1, ""); err != nil {
		t.Fatal(err)
	}
	check(&owner, 0)
}

func TestPersonalFiltersOutsideFavorites(t *testing.T) {
	db, err := sql.Open("sqlite3", ":memory:")
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	schema, err := os.ReadFile("../../db/schema.sql")
	if err != nil {
		t.Fatal(err)
	}
	if err = dbpkg.Migrate(db, string(schema)); err != nil {
		t.Fatal(err)
	}
	_, err = db.Exec(`INSERT INTO entries(type,ccf_domain,ccf_level,ccf_abbr,ccf_full,is_ccf,catalog_source) VALUES
		('journal','','','A','active',1,'ccf'), ('journal','','','B','old',0,'historical_ccf'),
		('journal','','','C','other',0,'historical_non_ccf'), ('conference','','','D','conf',1,'ccf');
		INSERT INTO users(username,password_hash) VALUES ('owner','hash');
		INSERT INTO favorites(device_id,entry_id) VALUES ('user:1',1);
		INSERT INTO submissions(device_id,user_id,entry_id,status) VALUES
			('user:1',NULL,1,'返修'), ('user:1',NULL,2,'已投稿'), ('user:1',1,3,'已投稿');
		INSERT INTO notes(device_id,user_id,entry_id,content) VALUES
			('user:1',NULL,1,''), ('user:1',NULL,2,'guest'), ('user:1',NULL,4,'conf'), ('user:1',1,3,'account')`)
	if err != nil {
		t.Fatal(err)
	}
	repo := NewEntryRepo(db)
	owner := 1
	check := func(q model.ListQuery, total int64, wantID int) {
		t.Helper()
		q.DeviceID, q.PerPage, q.Sort, q.Order = "user:1", 1, "name", "asc"
		if q.Page == 0 {
			q.Page = 1
		}
		items, n, err := repo.List(&q)
		if err != nil || n != total || (wantID == 0 && len(items) != 0) || (wantID != 0 && (len(items) != 1 || items[0].ID != wantID)) {
			t.Fatalf("filter %+v: total=%d items=%+v err=%v", q, n, items, err)
		}
	}
	check(model.ListQuery{Type: "journal"}, 1, 1)
	check(model.ListQuery{Status: "any"}, 2, 1)
	check(model.ListQuery{Status: "any", Page: 2}, 2, 2)
	check(model.ListQuery{Status: "any", Favorites: true}, 1, 1)
	check(model.ListQuery{Status: "已投稿", Favorites: true}, 0, 0)
	check(model.ListQuery{Status: "已投稿", HasNote: true}, 1, 2)
	check(model.ListQuery{Status: "返修", HasNote: true}, 0, 0)
	check(model.ListQuery{HasNote: true}, 2, 2)
	check(model.ListQuery{HasNote: true, Type: "conference"}, 1, 4)
	check(model.ListQuery{HasNote: true, Catalog: "non_ccf"}, 0, 0)
	check(model.ListQuery{HasNote: true, Status: "any", UserID: &owner}, 1, 3)
	check(model.ListQuery{Status: "返修", UserID: &owner}, 0, 0)
}

func TestUnfavoritePreservesSubmissionAndChecksTags(t *testing.T) {
	db, err := sql.Open("sqlite3", ":memory:?_foreign_keys=on")
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	schema, err := os.ReadFile("../../db/schema.sql")
	if err != nil {
		t.Fatal(err)
	}
	must := func(err error) {
		t.Helper()
		if err != nil {
			t.Fatal(err)
		}
	}
	must(dbpkg.Migrate(db, string(schema)))
	_, err = db.Exec(`INSERT INTO entries(type,ccf_domain,ccf_level,ccf_abbr,ccf_full) VALUES ('journal','','','','one');
		INSERT INTO users(username,password_hash) VALUES ('owner','hash');
		INSERT INTO user_tags(user_id,name) VALUES (1,'keep');
		INSERT INTO favorites(device_id,user_id,entry_id,tags) VALUES ('user:1',1,1,'["keep"]')`)
	must(err)
	f := NewFavoriteRepo(db)
	owner := 1
	check := func(user *int, fav bool, status string, tags ...string) {
		t.Helper()
		items, count, err := NewEntryRepo(db).List(&model.ListQuery{DeviceID: "user:1", UserID: user, Page: 1, PerPage: 10})
		if err != nil || count != 1 || len(items) != 1 || items[0].IsFavorite != fav || items[0].SubmissionStatus != status || !slices.Equal(items[0].Tags, tags) {
			t.Fatalf("unexpected personal data: %+v (%v)", items, err)
		}
	}
	must(f.Add("user:1", nil, 1, []string{"new"}))
	must(f.UpdateSubmission("user:1", nil, 1, "已投稿"))
	if err := f.Remove("user:1", nil, 1, []string{"stale"}); err != ErrStaleTag {
		t.Fatalf("stale removal: %v", err)
	}
	check(nil, true, "已投稿", "new")
	check(&owner, true, "", "keep")
	must(f.Remove("user:1", nil, 1, []string{"new"}))
	check(nil, false, "已投稿")
	must(f.UpdateSubmission("user:1", nil, 1, "返修"))
	must(f.Add("user:1", nil, 1, []string{"new", "keep"}))
	check(nil, true, "返修", "new", "keep")
	must(f.UpdateSubmission("", &owner, 1, "录用"))
	must(NewUserRepo(db).MergeDeviceData("user:1", owner))
	check(nil, false, "")
	check(&owner, true, "录用", "keep", "new")
	must(f.Remove("", &owner, 1, []string{"keep", "new"}))
	check(&owner, false, "录用")
	must(f.UpdateSubmission("", &owner, 1, ""))
	check(&owner, false, "")
	if err := f.UpdateSubmission("", &owner, 1, "已投稿"); err != sql.ErrNoRows {
		t.Fatalf("status created without favorite: %v", err)
	}
}
