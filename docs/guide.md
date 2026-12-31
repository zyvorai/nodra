# Nodra guide

Local routes, backpressure, twins, app reconciliation, Kubernetes, the console, CLI, security and tests.

[Back to the README](https://github.com/zyvorai/nodra/blob/main/README.md)

## Why Nodra

Edge systems fail differently from datacenters. WAN links disappear, devices use several protocols, remote machines are hard to touch, and cloud-only automation becomes useless exactly when a site needs it most.

| When this happens… | Nodra gives you… |
|---|---|
| The WAN drops and telemetry vanishes | **An append-only, fsynced WAL** that is replayed after restart and forwarded when the WAN returns |
| The MES on site still needs the data during the outage | **Local routes** with topic filters, field filters and transforms, executed at the edge |
| PLCs speak Modbus, trucks speak J1939, the plant speaks OPC-UA | **Built-in connectors** for Modbus TCP/RTU, J1939, OPC-UA, serial and NATS, plus a Connector SDK |
| A full disk takes down the gateway | **Explicit backpressure** by bytes and events: `reject`, `drop-oldest` or `drop-newest` |
| Failed cloud deliveries disappear silently | **A dead-letter queue** that keeps payload and history; inspect, replay or delete |
| Rolling out an app to 40 sites means 40 SSH sessions | **Docker app reconciliation** and staged OTA campaigns from one control plane |

![Capabilities at a glance: Ingest, Endure, Fleet, Operate](ux/readme-capabilities.jpg)

### Is this for you?

Nodra is a small, source-available, offline-first edge runtime on a site's own hardware. It is not a no-code automation platform, not a managed cloud IoT service, and not a full HA platform today (file mode is one replica).

## How it fits together

![Edge agent at the site, control plane when you can reach it: nodrad, nodra-server, nodractl, nodra-relay-bridge](ux/readme-how-it-works.jpg)

Nodra keeps the local path alive:

```text
PLC / sensor / app
        │
   MQTT or HTTP
        │
        ▼
      nodrad
        │
   ┌────┼─────────────┐
   │    │             │
 local  │         durable WAL
 route  │             │
   │    │             └─────► Nodra control plane when WAN returns
   ▼    ▼
 MES   local AI/app
```

### Architecture

See [docs/ARCHITECTURE.md](ARCHITECTURE.md). File mode uses append-only fsynced WALs with in-memory indexes and periodic compaction. Postgres mode reads fleet state from the database.

### Protocol strategy

The core provides local runtime, durability, fleet state, twins, and deployment reconciliation. Protocol adapters plug in:

- HTTP + MQTT 3.1.1 ingress
- Modbus TCP/RTU, J1939, OPC-UA, NATS, serial/USB
- Connector SDK

Planned: Zenoh, Kafka bridge. See `pkg/connector` and [ROADMAP.md](https://github.com/zyvorai/nodra/blob/main/ROADMAP.md).

## Local routes

Local routes live in `nodrad.json` and execute at the edge even if the WAN is down:

```json
{
  "local_routes": [
    {
      "name": "Local MES",
      "topic": "factory/+/telemetry",
      "target_url": "http://127.0.0.1:7070/events",
      "method": "POST",
      "timeout": "3s",
      "filter": {
        "exists": ["c"],
        "min": {"c": 0},
        "max": {"c": 80},
        "equals": {"status": "ok"},
        "in": {"line": ["1", "2"]}
      },
      "transform": {
        "set_headers": {"x-source": "nodra"},
        "drop_fields": ["raw"],
        "set_fields": {"unit": "C"},
        "wrap_as": "reading",
        "topic_rewrite": "mes/{{topic}}"
      }
    }
  ]
}
```

`filter` and `transform` are optional and evaluated per route at the edge — no scripting, just data. Cloud forwarding and local routing are independent. A local destination failure enters the agent's durable local-delivery WAL and retries with backoff.

## Backpressure and disk protection

```json
{
  "max_spool_bytes": 2147483648,
  "max_spool_events": 1000000,
  "spool_policy": "reject"
}
```

- `reject` — safest default. HTTP 507 / MQTT failure when the spool is full.
- `drop-oldest` — keep recent data at the cost of older data.
- `drop-newest` — preserve queued history and reject the new event.

## Cloud routes and dead letters

```bash
nodractl --server http://127.0.0.1:8080 --token "$NODRA_ADMIN_TOKEN" \
  routes create \
  --name analytics \
  --topic 'factory/+/telemetry' \
  --target https://analytics.example.com/edge

nodractl --token "$NODRA_ADMIN_TOKEN" dlq list
nodractl --token "$NODRA_ADMIN_TOKEN" dlq replay dlv_...
```

## Device twins

```bash
nodractl --token "$NODRA_ADMIN_TOKEN" twins desired plc-1 \
  --json '{"speed":1200,"mode":"auto"}'
```

`nodrad` caches desired twin state locally. Adapters report actual state:

```http
POST /v1/twins/plc-1/reported
Authorization: Bearer <local-token>
Content-Type: application/json

{"reported":{"speed":1198,"mode":"auto"}}
```

## Certificate identity / mTLS

```bash
nodra-server --pki --data /var/lib/nodra ...
nodrad init ... --request-certificate
```

The edge private key is generated locally and never leaves the site. Enforce mTLS with HTTPS + `--client-ca` and `--require-client-cert` / `NODRA_REQUIRE_CLIENT_CERT`. Bearer credentials remain supported for bootstrap.

## Docker app reconciliation

```bash
nodractl --token "$NODRA_ADMIN_TOKEN" deployments create \
  --site site_... \
  --name vision-worker \
  --version 2.1.0 \
  --image ghcr.io/example/vision:2.1.0 \
  --desired running
```

Run the agent with `runner: "docker"` (opt-in; not in the default Kubernetes agent manifest). Optional cosign verification via `signature_mode`; unhealthy deployments roll back after `deploy_health_grace`. See [`docs/SECURITY-MODEL.md`](SECURITY-MODEL.md).

## Kubernetes

```bash
# Demo (kind + Helm + sim)
./scripts/demo-k8s.sh

# Demo Helm profile
helm upgrade --install nodra ./charts/nodra \
  --namespace nodra-demo --create-namespace \
  -f charts/nodra/values-demo.yaml \
  --set image.repository=ghcr.io/zyvorai/nodra --set image.tag=v0.2.6

# Production-shaped (one replica, Postgres, cert-manager TLS)
helm upgrade --install nodra ./charts/nodra \
  --namespace nodra --create-namespace \
  -f charts/nodra/values-production.yaml
```

Create Secret `nodra-production` first ([docs/DEPLOYMENT.md](DEPLOYMENT.md)). Helm defaults to one replica; file mode refuses `replicaCount > 1`. Postgres sharing is not a full HA claim.

Raw manifests: `deployments/kubernetes/`. Demo kustomize: `deployments/kustomize/demo`.

## Web console

Embedded static UI (no CDN):

| Tab | Contents |
|---|---|
| Overview | Fleet counts + live activity preview |
| Sites | Enrolled sites |
| Devices | Devices and twins |
| Streams | Cloud routes |
| Apps | Deployments and alerts |
| Dead letters | Replayable DLQ |
| Logs | Terminal-style activity stream |

## CLI

```text
nodractl status | status json | preflight | doctor
nodractl support-bundle --out DIR
nodractl overview | sites list | sites revoke SITE_ID
nodractl devices | twins list | twins desired DEVICE_ID --json '{}'
nodractl routes list|create|delete
nodractl deployments list|create
nodractl alerts list|resolve
nodractl dlq list|replay|delete
nodractl events | publish ...
```

## Capabilities

### Ingress

- **MQTT 3.1.1** — CONNECT, SUBSCRIBE, PUBLISH QoS 0/1/2 (exactly-once both ways), persistent sessions for queued QoS 1/2, local subscriber fan-out. Optional broker TLS and client certificates.
- **HTTP** — `POST /v1/publish` with optional local bearer protection.
- **Industrial** — Modbus TCP/RTU, J1939, OPC-UA, Linux serial, NATS subscribe bridge, Connector SDK.

### Durability

- **Offline-first WAL** — append-only, fsynced, replayed after restart, compacted automatically.
- **Explicit backpressure** — cap by bytes and event count; `reject`, `drop-oldest`, or `drop-newest`.
- **Local routes** — MQTT-style topic filters to local HTTP services while the WAN is down.
- **Transactional ACK** — server ACKs only after matching deliveries and the event are durably committed.
- **Dead-letter queue** — failed deliveries retain payload/history; inspect, replay, or delete.

### Fleet

- **Device twins** — desired state in the control plane, reported state from the edge, locally cached by `nodrad`.
- **Site identity** — optional CSR enrollment; private key stays on the edge. Self-rotation + X.509 CRL.
- **Fleet revocation** — revoked sites get a distinguishable `403 site_revoked`.
- **Edge app reconciliation** — Docker desired `running|stopped` state, env, ports, volumes, command.
- **Optional Postgres store** — revision-checked fleet reads and concurrent delivery claims (not a full HA claim).

### Ops

- Embedded Zyvor console (no CDN) with Overview, Sites, Devices, Streams, Apps, Dead letters, Logs.
- Optional OIDC SSO → admin/viewer roles; viewer/admin RBAC.
- Prometheus metrics; A–Z `nodra-sim` live fleet demo.
- Kubernetes-ready: Helm, Kustomize, Restricted Pod Security, non-root 65532.
- Supply chain: CodeQL, race tests, govulncheck, multi-arch OCI, SBOM, provenance, keyless cosign.

## Security defaults

- Admin bearer on the management API; optional viewer token (GET-only)
- Console login with rate-limited failures; optional OIDC SSO
- Local HTTP ingest requires `local_token` unless explicitly opened
- Optional MQTT auth, broker TLS, client certificates
- CSR enrollment; site revocation; optional control-plane mTLS
- Non-root 65532, read-only rootfs, dropped capabilities, RuntimeDefault seccomp
- No external JS/fonts/CDN in the dashboard

See [SECURITY.md](https://github.com/zyvorai/nodra/blob/main/SECURITY.md) and [docs/SECURITY-MODEL.md](SECURITY-MODEL.md).

## Testing

```bash
make test && make race && make vet
make smoke && make qualify
make demo-k8s
./scripts/release-check.sh
```

| Target | Covers |
|---|---|
| `make smoke` | Control plane + agent + login + list APIs |
| `make qualify` | Software matrix → `evidence/qualification/` |
| `make demo-k8s` | kind + Helm + sim |
| `make test-all` | Build, local smoke, optional remote |

GitHub CI: current + min Go, govulncheck, container build, Helm lint, kind E2E, CodeQL.

## Part of the Zyvor stack

How the edge products fit: [docs/INTEGRATIONS.md](INTEGRATIONS.md).

| Product | Role next to Nodra |
|---|---|
| **Nodra** | Edge data plane: ingress, WAL, routes, twins, apps, staged OTA campaigns |
| **[Zyvor Device Agent](https://github.com/zyvorai/zyvor-device-agent)** | Publishes inventory, status and sensors into Nodra over MQTT; J1939 CAN streams via `connectors/j1939` |
| **[Zyvor OTA](https://github.com/zyvorai/ota)** | Owns download, verification, A/B activation and rollback; Nodra delivers commands and progress and runs the campaigns ([docs/OTA_INTEGRATION.md](OTA_INTEGRATION.md)) |
| **[Yard](https://github.com/zyvorai/yard)** | Asset operations; Yard connectors pull Nodra devices, twins and OTA campaigns |
| **[relay-pubsub](https://github.com/zyvorai/relay-pubsub)** | `nodra-relay-bridge` maps Nodra deliveries into Zyvor Relay events, directly or through this Pub/Sub gateway ([docs/RELAY.md](RELAY.md)) |

→ [zyvor.dev](https://zyvor.dev)

## Optional: Gateway API front door (Setura)

Besides the classic Ingress, the Helm chart can expose the service through a [Setura](https://github.com/zyvorai/zyvor-setura-gateway) Gateway API front door. It is off by default and the Ingress is unchanged.

```sh
# once per cluster: install the Setura controller
setura gateway install --image ghcr.io/zyvorai/zyvor-setura-gateway:0.10.0 --namespace setura-system | kubectl apply -f -

# then switch the chart from Ingress to Gateway (enable one, not both)
helm upgrade --install nodra charts/nodra --set gateway.enabled=true --set ingress.enabled=false
```

The Gateway and HTTPRoute mirror the Ingress hosts, paths and backends. Set `gateway.tls.enabled=true` for an HTTPS listener.
