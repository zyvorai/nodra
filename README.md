<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/social/nodra-banner-dark.png">
  <img src="docs/social/nodra-banner-light.png" width="840" alt="Nodra: the WAN drops, the site runs. Offline-first edge runtime for MQTT and HTTP.">
</picture>

[![CI](https://github.com/zyvorai/nodra/actions/workflows/ci.yml/badge.svg)](https://github.com/zyvorai/nodra/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/zyvorai/nodra?label=release&color=0071e3)](https://github.com/zyvorai/nodra/releases)
[![License: Zyvor Production Licence v2.0](https://img.shields.io/badge/license-Zyvor_Production_Licence_v2.0-0071e3)](LICENSE)

[Quickstart](#quickstart) &nbsp;·&nbsp; [Guide](docs/guide.md) &nbsp;·&nbsp; [Architecture](docs/ARCHITECTURE.md) &nbsp;·&nbsp; [FAQ](docs/FAQ.md)

</div>

![Edge agent at the site, control plane when you can reach it: nodrad, nodra-server, nodractl, nodra-relay-bridge](docs/ux/readme-how-it-works.jpg)

Offline-first edge runtime that runs on a site's own hardware: local MQTT/HTTP ingress, durable store-and-forward, local routes, device twins, edge app reconciliation and a web console. WAN loss is a first-class operating mode.

## Quickstart

Requires Go 1.26+.

```bash
git clone https://github.com/zyvorai/nodra.git
cd nodra
make build

export NODRA_ADMIN_TOKEN='change-this-admin-token'
export NODRA_ENROLLMENT_TOKEN='change-this-enrollment-token'
export NODRA_ADMIN_USER='admin'
export NODRA_ADMIN_PASSWORD='change-this-admin-token'
export NODRA_LOCAL_TOKEN='change-this-local-token'
./bin/nodra-server --listen :8080 --data ./data
```

In a second shell with the same variables, create and start an edge agent:

```bash
./bin/nodrad init --config ./nodrad.json --server http://127.0.0.1:8080 \
  --site factory-west --enrollment-token "$NODRA_ENROLLMENT_TOKEN" \
  --data ./edge-data --listen 127.0.0.1:9091 --mqtt-listen 127.0.0.1:1883 \
  --local-token "$NODRA_LOCAL_TOKEN"
./bin/nodrad --config ./nodrad.json
```

In a third, publish an event:

```bash
./bin/nodractl publish --agent http://127.0.0.1:9091 --token "$NODRA_LOCAL_TOKEN" \
  --topic factory/line-1/temperature --data '{"c":31.2}'
```

Open `http://127.0.0.1:8080` and **Sign in**. Full demo path: [docs/DEMO.md](docs/DEMO.md). Kubernetes demo (kind and Helm): `./scripts/demo-k8s.sh`, sign in `admin` / `nodra-demo-admin`. Compose: `docker compose up --build`.

## What you get

| Feature | What it does |
|---|---|
| **Durable WAL** | Append-only and fsynced, replayed after restart and forwarded when the WAN returns. |
| **Local routes** | Topic filters, field filters and transforms, executed at the edge. [Guide](docs/guide.md#local-routes) |
| **Connectors** | MQTT 3.1.1 (QoS 0/1/2) and HTTP ingress; Modbus TCP/RTU, J1939, OPC-UA, serial and NATS; a Connector SDK. |
| **Backpressure and dead letters** | Cap by bytes and events (`reject`, `drop-oldest`, `drop-newest`); inspect, replay or delete failed deliveries. |
| **Fleet** | Device twins, site enrollment and revocation, Docker app reconciliation and staged OTA campaigns. |
| **Console and CLI** | An embedded web console with no CDN, `nodractl`, and Prometheus metrics. |

## Maturity

A single-control-plane release, not an HA platform (file mode is one replica). A four-hour lab soak passed 2026-09-21; a 24h soak was in progress (not signed until judged). 72h/7d, Nodra-built-in PITR and the rest of the 1.0 gates remain open. Limits: [docs/SCALE.md](docs/SCALE.md) · Upgrade: [docs/UPGRADE.md](docs/UPGRADE.md).

## Documentation

| Topic | Pages |
|---|---|
| Start | [Guide](docs/guide.md) · [Demo](docs/DEMO.md) · [Troubleshooting](docs/TROUBLESHOOTING.md) |
| Operate | [Deployment](docs/DEPLOYMENT.md) · [Operations](docs/OPERATIONS.md) · [Production](docs/PRODUCTION.md) |
| Design | [Architecture](docs/ARCHITECTURE.md) · [Security model](docs/SECURITY-MODEL.md) · [Integrations](docs/INTEGRATIONS.md) |
| Project | [Changelog](CHANGELOG.md) · [Roadmap](ROADMAP.md) · [Security](SECURITY.md) · [Contributing](CONTRIBUTING.md) |

## Support

Under the [Free Use Addendum](FREE-USE-ADDENDUM.md), evaluation is free for 60 days on any number of nodes (no production use), and use on up to 3 nodes for your own internal operations, production included, is free; beyond that a paid Order is needed. If it helps you, you can donate any amount you like: <https://rzp.io/rzp/utwdYh3>. A donation is voluntary and supports development and maintenance. It is not a purchase: it buys no support, SLA, features, priority or license, and it is not tax-deductible (Zyvor AI Labs Private Limited is a company, not a charity). Support contracts are separate: [sales@zyvor.dev](mailto:sales@zyvor.dev).

## License

**Free, with no order** ([Nodra Free Use Addendum](FREE-USE-ADDENDUM.md)): evaluate on any number of nodes for 60 days (no production use), or run up to 3 nodes, production included. This applies where other text here says a paid order is needed.

Nodra is source-available under the **[Zyvor Production Licence v2.0](LICENSE)** (SPDX `LicenseRef-Zyvor-Production-2.0`, also in [LICENSES/](LICENSES/LicenseRef-Zyvor-Production-2.0.txt); see [NOTICE](NOTICE)). Under the [Free Use Addendum](FREE-USE-ADDENDUM.md), evaluation is free for 60 days on any number of nodes (no production use), and use on up to 3 nodes for your own internal operations, production included, is free; beyond that a paid Order is needed.

**Zyvor Enterprise** adds what production teams ask for: supported releases, deployment and upgrade guidance, priority incident triage, a named technical contact and 24x7 critical intake. Plans and terms: [docs/SUBSCRIPTION-MODEL.md](docs/SUBSCRIPTION-MODEL.md) · [Pricing](https://zyvor.dev/pricing?utm_source=github&utm_medium=nodra&utm_campaign=readme_license) · [sales@zyvor.dev](mailto:sales@zyvor.dev). Support from USD 8-18 per device per year (INR 793-1,784 incl. GST in India), USD 5,000 (INR 495,600) annual minimum; buy / get a quote at [zyvor.dev/buy](https://zyvor.dev/buy). Orders of USD 5,000 or more and quotes are invoiced in USD through Skydo.

Product page: [zyvor.dev/nodra](https://zyvor.dev/nodra?utm_source=github&utm_medium=nodra&utm_campaign=readme_suite). Report vulnerabilities per [SECURITY.md](SECURITY.md); contributions per [CONTRIBUTING.md](CONTRIBUTING.md).
