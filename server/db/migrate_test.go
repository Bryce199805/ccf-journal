package db

import (
	"database/sql"
	"os"
	"testing"

	_ "github.com/mattn/go-sqlite3"
)

func TestUpgradeExistingSubmissions(t *testing.T) {
	database, err := sql.Open("sqlite3", ":memory:?_foreign_keys=on")
	if err != nil {
		t.Fatal(err)
	}
	defer database.Close()
	baseline, err := os.ReadFile("schema.sql")
	if err != nil {
		t.Fatal(err)
	}
	tx, err := database.Begin()
	if err != nil {
		t.Fatal(err)
	}
	if err := migrateLegacy(tx, string(baseline)); err != nil {
		t.Fatal(err)
	}
	if _, err := tx.Exec(journalLookupMigration + submissionMigration); err != nil {
		t.Fatal(err)
	}
	if _, err := tx.Exec(`INSERT INTO entries(type,ccf_domain,ccf_level,ccf_abbr,ccf_full) VALUES ('journal','','','','one'), ('journal','','','','two');
		INSERT INTO users(username,password_hash) VALUES ('reader','hash');
		INSERT INTO favorites (device_id,user_id,entry_id,tags,submission_status) VALUES
			('user:1',1,1,'["keep"]','返修'),('user:1',NULL,1,'[]','待投稿'),('other',NULL,2,'[]','');`); err != nil {
		t.Fatal(err)
	}
	if err := tx.Commit(); err != nil {
		t.Fatal(err)
	}
	for i := 0; i < 2; i++ {
		if err := Migrate(database, string(baseline)); err != nil {
			t.Fatal(err)
		}
	}
	for query, want := range map[string]int{
		"SELECT count(*) FROM submissions":                                        2,
		"SELECT count(*) FROM submissions WHERE user_id=1 AND status='返修'":        1,
		"SELECT count(*) FROM submissions WHERE user_id IS NULL AND status='待投稿'": 1,
		`SELECT count(*) FROM favorites WHERE id=1 AND tags='["keep"]'`:           1,
		"SELECT count(*) FROM favorites":                                          3,
	} {
		var n int
		if err := database.QueryRow(query).Scan(&n); err != nil || n != want {
			t.Fatalf("%s: got %d, want %d: %v", query, n, want, err)
		}
	}
}
