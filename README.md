# forum DM encryption

The crypto for diyhrt.coffee forum messages. Nothing else on the site touches
your keys, so this is the whole thing to audit.

## Verify it

`e2ee-core.js` is served as a plain file. No bundling, no minification, no build
step, so checking it is one command instead of reproducing a build.

```sh
curl -s https://forum.diyhrt.coffee/e2ee/e2ee-core.js | sha384sum
sha384sum e2ee-core.js
```

Matching digests mean you're running what's published here. If they don't match,
the code in your browser isn't this code. Don't send anything sensitive, and say
so somewhere public.

`MANIFEST.json` has digests for every file.

## Verify who pushed it

Commits are signed with the key that signs the warrant canary. There's no
account name attached, just the key, so check the signature.

```
33AA9E20 C6D5FA57 B056C488 E608EDED D5FB9ECF
```

```sh
curl -s https://diyhrt.coffee/api/v1/canary | jq -r .publicKey | gpg --import
gpg --fingerprint 33AA9E20C6D5FA57B056C488E608EDEDD5FB9ECF
git log --show-signature
```

Every commit should come back `Good signature` from that key.

GitHub marks these verified as well. That's a faster glance but a weaker claim:
it means GitHub thinks a key matches an account on GitHub. The command above
checks against the key published on the canary page instead, which doesn't
depend on GitHub being honest or unbreached.

## Files

| | |
| --- | --- |
| `e2ee-core.js` | all the crypto, ~150 lines |
| `libsodium-wrappers.js` | libsodium 0.8.4, straight from npm |
| `libsodium-sumo.js` | its wasm core, straight from npm |
| `MANIFEST.json` | digests |
| `e2ee-manifest.mjs` | regenerates MANIFEST.json |

The libsodium files come from `libsodium-wrappers-sumo@0.8.4` and
`libsodium-sumo@0.8.4`. Pull those from npm and diff if you'd rather not take
our word that they're unmodified.

## What it does

- X25519 keypair per account, generated in your browser
- `crypto_box_easy` per message, fresh nonce each time
- private key wrapped with argon2id from a passphrase that never leaves your
  device, so the copy on the server is useless alone
- blake2b fingerprints for checking a contact out of band

The unlocked key sits in a variable and dies with the tab. It never goes to
localStorage or IndexedDB, where a script running later could read it.

## What this doesn't fix

Publishing stops anyone quietly shipping key-stealing code to everyone, because
the digest would change and someone would notice.

It doesn't stop a server serving one specific person a different file. Only
somebody running the check catches that, so it's a shell command rather than a
button on the page. Tampered code can lie about its own hash.

Metadata isn't hidden either. The server knows who talks to whom and when, just
not what was said. If being connected to someone is the risk, use SimpleX or
Signal instead. This isn't built for that.

No forward secrecy yet: keys are long-term, so a passphrase plus the stored blob
reads old messages. Group chats aren't built either.
