// Copyright 2026 Zyvor AI Labs · https://zyvor.dev
// SPDX-License-Identifier: LicenseRef-Zyvor-Production-2.0

package web

import "embed"

// Assets contains the self-contained dashboard. No CDN or external font calls are used.
//
//go:embed index.html app.css app.js login.css theme.js zyvor-mark.svg art-*.svg
var Assets embed.FS
