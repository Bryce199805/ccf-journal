-- A submission may outlive the favorite that was used to start tracking it.
CREATE TABLE submissions (
    device_id TEXT NOT NULL,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    entry_id INTEGER NOT NULL REFERENCES entries(id) ON DELETE CASCADE,
    status TEXT NOT NULL CHECK (status IN ('待投稿', '已投稿', '审稿中', '返修', '录用', '拒稿'))
);
CREATE UNIQUE INDEX idx_submissions_device_entry ON submissions(device_id, entry_id) WHERE user_id IS NULL;
CREATE UNIQUE INDEX idx_submissions_user_entry ON submissions(user_id, entry_id) WHERE user_id IS NOT NULL;
INSERT INTO submissions (device_id, user_id, entry_id, status)
SELECT device_id, user_id, entry_id, submission_status FROM favorites WHERE submission_status <> '';
ALTER TABLE favorites DROP COLUMN submission_status;
PRAGMA user_version = 4;
