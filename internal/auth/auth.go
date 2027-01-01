// Copyright 2026 Zyvor AI Labs · https://zyvor.dev
// SPDX-License-Identifier: LicenseRef-Zyvor-Production-2.0

package auth

import (
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/hex"
)

func NewToken(bytes int) (string, error) {
	b := make([]byte, bytes)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	return hex.EncodeToString(b), nil
}

func Hash(token string) string {
	s := sha256.Sum256([]byte(token))
	return hex.EncodeToString(s[:])
}

func EqualHash(hash, token string) bool {
	a, err1 := hex.DecodeString(hash)
	bSum := sha256.Sum256([]byte(token))
	if err1 != nil || len(a) != len(bSum) {
		return false
	}
	return subtle.ConstantTimeCompare(a, bSum[:]) == 1
}

// compareKey is random per process. EqualToken only needs equal-length digests
// for a constant time comparison; nothing it computes is stored.
var compareKey = func() []byte {
	k := make([]byte, 32)
	if _, err := rand.Read(k); err != nil {
		panic(err)
	}
	return k
}()

func EqualToken(a, b string) bool {
	digest := func(s string) []byte {
		m := hmac.New(sha256.New, compareKey)
		_, _ = m.Write([]byte(s))
		return m.Sum(nil)
	}
	return hmac.Equal(digest(a), digest(b))
}
