ALTER TABLE favorites ADD COLUMN submission_status TEXT NOT NULL DEFAULT ''
    CHECK (submission_status IN ('', '待投稿', '已投稿', '审稿中', '返修', '录用', '拒稿'));
PRAGMA user_version = 3;
