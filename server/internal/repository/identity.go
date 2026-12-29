package repository

import "strconv"

// Account ownership is determined by user_id; device_id remains non-null for legacy consumers.
func accountDeviceID(userID int) string {
	return "user:" + strconv.Itoa(userID)
}

// alias is an internal SQL table alias. A guest-supplied device ID can never
// confer ownership of an account record, even if it looks like "user:1".
func ownerPredicate(alias string, userID *int) string {
	if userID != nil {
		return alias + ".user_id=?"
	}
	return alias + ".user_id IS NULL AND " + alias + ".device_id=?"
}
