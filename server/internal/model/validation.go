package model

import (
	"errors"
	"regexp"
	"strings"
	"unicode/utf8"
)

const (
	MaxNoteRunes   = 4000
	MaxTagsPerItem = 20
	MaxTagRunes    = 20
)

var (
	usernamePattern = regexp.MustCompile(`^[A-Za-z0-9_-]{3,32}$`)
	deviceIDPattern = regexp.MustCompile(`^[A-Za-z0-9_-]{4,64}$`)
	tagColorPattern = regexp.MustCompile(`^[A-Za-z0-9_-]{1,20}$`)

	ErrTooManyTags = errors.New("too many tags")
	ErrInvalidTag  = errors.New("invalid tag")
	ErrNoteTooLong = errors.New("note exceeds maximum length")
)

func ValidUsername(s string) bool {
	return usernamePattern.MatchString(s)
}

func ValidDeviceID(s string) bool {
	return deviceIDPattern.MatchString(s)
}

func ValidTagColor(s string) bool {
	return s == "" || tagColorPattern.MatchString(s)
}

func hasControlChars(s string) bool {
	for _, r := range s {
		if r < 0x20 || r == 0x7f {
			return true
		}
	}
	return false
}

func ValidateTags(tags []string) error {
	if len(tags) > MaxTagsPerItem {
		return ErrTooManyTags
	}
	for _, t := range tags {
		if strings.TrimSpace(t) == "" || hasControlChars(t) {
			return ErrInvalidTag
		}
		n := utf8.RuneCountInString(t)
		if n < 1 || n > MaxTagRunes {
			return ErrInvalidTag
		}
	}
	return nil
}

func ValidateNoteText(content string, base *string) error {
	if utf8.RuneCountInString(content) > MaxNoteRunes {
		return ErrNoteTooLong
	}
	if base != nil && utf8.RuneCountInString(*base) > MaxNoteRunes {
		return ErrNoteTooLong
	}
	return nil
}
