// Copyright 2027 Zyvor AI Labs · https://zyvor.dev
// SPDX-License-Identifier: LicenseRef-Zyvor-Production-2.0

package main

import "github.com/zyvorai/nodra/internal/agent"

// redacted is the copy of a config that is safe to print: terminal output ends up
// in shell history captures and container logs. The saved file keeps the values.
func redacted(c agent.Config) agent.Config {
	for _, secret := range []*string{&c.EnrollmentToken, &c.AgentToken, &c.LocalToken, &c.MQTTPassword} {
		if *secret != "" {
			*secret = "(redacted, see the config file)"
		}
	}
	clients := append([]agent.MQTTClient(nil), c.MQTTClients...)
	for i := range clients {
		clients[i].Password = "(redacted, see the config file)"
	}
	c.MQTTClients = clients
	return c
}
