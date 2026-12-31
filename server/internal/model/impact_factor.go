package model

import (
	"encoding/json"
	"errors"
	"net/url"
	"time"
)

// Edition denotes the JCR release, not the citation year. Previous is only
// supplied when the prior snapshot also matches the preceding edition.
type ImpactFactorReview struct {
	Edition   int       `json:"edition"`
	CheckedAt time.Time `json:"checkedAt"`
	SourceURL string    `json:"sourceUrl"`
	Previous  *float64  `json:"previous,omitempty"`
}

func ValidSourceURL(value string) bool {
	source, err := url.Parse(value)
	return err == nil && source.Scheme == "https" && source.Hostname() != "" && source.User == nil
}

func (r *ImpactFactorReview) Valid() bool {
	return ValidSourceURL(r.SourceURL) &&
		r.Edition >= 2000 && r.Edition <= r.CheckedAt.UTC().Year() && (r.Previous == nil || *r.Previous > 0)
}

func (r *ImpactFactorReview) Scan(src any) error {
	text, ok := src.(string)
	if !ok || json.Unmarshal([]byte(text), r) != nil || !r.Valid() {
		return errors.New("invalid impact factor review")
	}
	return nil
}
