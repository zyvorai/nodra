<div align="center">

<img src="docs/assets/hero.svg" width="100%" alt="Nodra: the WAN drops, the site runs. Offline-first edge runtime for MQTT and HTTP.">

[![CI](https://github.com/zyvorai/nodra/actions/workflows/ci.yml/badge.svg)](https://github.com/zyvorai/nodra/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/zyvorai/nodra?label=release&color=0071e3)](https://github.com/zyvorai/nodra/releases)
[![License: Zyvor Production Licence v2.0](https://img.shields.io/badge/license-Zyvor_Production_Licence_v2.0-0071e3)](LICENSE)

[Quickstart](#quickstart) &nbsp;·&nbsp; [Guide](docs/guide.md) &nbsp;·&nbsp; [Architecture](docs/ARCHITECTURE.md) &nbsp;·&nbsp; [FAQ](docs/FAQ.md)

</div>

**The edge should not stop because the uplink did.**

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

<table>
<tr>
<td width="33%" valign="top">

**Durable WAL**

Append-only and fsynced, replayed after restart and forwarded when the WAN returns.

</td>
<td width="33%" valign="top">

**Local routes**

Topic filters, field filters and transforms, executed at the edge. [Guide](docs/guide.md#local-routes)

</td>
<td width="33%" valign="top">

**Connectors**

MQTT 3.1.1 (QoS 0/1/2) and HTTP ingress; Modbus TCP/RTU, J1939, OPC-UA, serial and NATS; a Connector SDK.

</td>
</tr>
<tr>
<td width="33%" valign="top">

**Backpressure and dead letters**

Cap by bytes and events (`reject`, `drop-oldest`, `drop-newest`); inspect, replay or delete failed deliveries.

</td>
<td width="33%" valign="top">

**Fleet**

Device twins, site enrollment and revocation, Docker app reconciliation and staged OTA campaigns.

</td>
<td width="33%" valign="top">

**Console and CLI**

An embedded web console with no CDN, `nodractl`, and Prometheus metrics.

</td>
</tr>
</table>

## Maturity

A single-control-plane release, not an HA platform (file mode is one replica). A four-hour lab soak passed 2026-09-21. A 24h soak was started the same day; no passing result for it is recorded. 72h/7d, Nodra-built-in PITR and the rest of the 1.0 gates remain open. Limits: [docs/SCALE.md](docs/SCALE.md) · Upgrade: [docs/UPGRADE.md](docs/UPGRADE.md).

## Documentation

| Topic | Pages |
|---|---|
| Start | [Guide](docs/guide.md) · [Demo](docs/DEMO.md) · [Troubleshooting](docs/TROUBLESHOOTING.md) |
| Operate | [Deployment](docs/DEPLOYMENT.md) · [Operations](docs/OPERATIONS.md) · [Production](docs/PRODUCTION.md) |
| Design | [Architecture](docs/ARCHITECTURE.md) · [Security model](docs/SECURITY-MODEL.md) · [Integrations](docs/INTEGRATIONS.md) |
| Project | [Changelog](CHANGELOG.md) · [Roadmap](ROADMAP.md) · [Security](SECURITY.md) · [Contributing](CONTRIBUTING.md) |

## Licence

**Free** on up to 3 nodes for your own use, production included.\
**Free to evaluate** for 60 days on any number of nodes (not for production).\
**Anything else** needs a paid order: [pricing](https://zyvor.dev/pricing) · sales@zyvor.dev

Source-available under the [Zyvor Production Licence v2.0](LICENSE) with the
[Free Use Addendum](FREE-USE-ADDENDUM.md). Those files are the terms; this is a summary.
Earlier releases keep the licence they shipped with.

Product page: [zyvor.dev/nodra](https://zyvor.dev/nodra?utm_source=github&utm_medium=nodra&utm_campaign=readme_suite). Report vulnerabilities per [SECURITY.md](SECURITY.md); contributions per [CONTRIBUTING.md](CONTRIBUTING.md).
