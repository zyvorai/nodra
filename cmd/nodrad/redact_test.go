// Copyright 2026 Zyvor AI Labs · https://zyvor.dev
// SPDX-License-Identifier: LicenseRef-Zyvor-Production-2.0

package main

import (
	"encoding/json"
	"strings"
	"testing"

	"github.com/zyvorai/nodra/internal/agent"
)

func TestRedactedHidesSecretsAndKeepsOriginal(t *testing.T) {
	cfg := agent.DefaultConfig()
	cfg.EnrollmentToken, cfg.LocalToken, cfg.MQTTPassword = "s-enroll", "s-local", "s-mqtt"
	cfg.MQTTClients = []agent.MQTTClient{{Username: "dev", Password: "s-client"}}
	b, err := json.Marshal(redacted(cfg))
	if err != nil {
		t.Fatal(err)
	}
	for _, s := range []string{"s-enroll", "s-local", "s-mqtt", "s-client"} {
		if strings.Contains(string(b), s) {
			t.Fatalf("%s printed", s)
		}
	}
	if cfg.EnrollmentToken != "s-enroll" || cfg.MQTTClients[0].Password != "s-client" {
		t.Fatal("original config changed")
	}
}
