# LiveKit server preparation

The classroom application code is in the main project. This folder contains a safe helper for generating the official LiveKit VM deployment files.

## Before running

- Use a computer with Docker installed.
- Have an adult account holder supervise any hosting-provider account, identity verification, or infrastructure changes.
- Do not purchase a VPS or enter payment details without the account holder's explicit approval.
- Do not paste API keys, API secrets, SSH private keys, or passwords into GitHub issues or chat.

## Generate the official Docker deployment

From a terminal in the repository:

```bash
bash livekit/prepare.sh
```

The helper downloads and runs the official `livekit/generate` container. Follow its prompts and use:

- LiveKit hostname: `live.bawabet-altamreed.com`
- TURN hostname: `turn.bawabet-altamreed.com`

Generated files are stored in `livekit/generated/`, which is excluded from Git because deployment output can contain credentials.

## What is still required before deployment

1. A Linux VM or dedicated host with a public IPv4 address and sufficient CPU, memory, and network capacity.
2. DNS-only A records for both `live` and `turn` pointing to that host.
3. Firewall access for TCP 80, 443, 7881 and UDP 3478, 50000–60000, matching the generated LiveKit configuration.
4. Run the generated installation script on the VM, or use the provider's cloud-init flow.
5. Configure the existing Cloudflare Worker with the matching LiveKit API key and secret as Worker secrets, and the LiveKit HTTPS/WSS URLs as variables.
6. Test two separate accounts and devices before any staged concurrency test.

GitHub stores the source and can automate deployment, but it does not provide the always-on UDP media server needed for LiveKit. The generated Docker files do not create a VM or make the hostname reachable by themselves.

Official guide: https://docs.livekit.io/transport/self-hosting/vm/
