# AP-0001: Optional Ed25519 Signing of Artifacts

**Status**: Proposed  
**Version**: 1.0  
**Date**: 2025-09-21  
**Author**: Apkallu Industries  
**Discussion**: GitHub Issue #XXX  

## Summary

This proposal introduces optional Ed25519 signing for AutoTrain Companion Artifacts.
It allows artifact creators to generate a cryptographic signature (`manifest.sig`) of `manifest.json` at bundle time, providing strong guarantees of authenticity and provenance.

## Motivation

While artifacts today are verifiable (via SHA-256 hashes), they are not authenticated.

Anyone could tamper with `manifest.json` and re-run `verify-artifact.py` to show “PASS,” since it only checks against that local manifest.

For public or collaborative sharing (e.g., publishing artifacts in a registry, CI/CD pipelines, or research reproducibility), consumers need assurance that the artifact really came from a trusted source.

Adding digital signatures solves this by enabling:

- **Authenticity** — Verify the artifact was created by a known maintainer or trusted team.
- **Tamper-proofing** — Any modification to the artifact after signing will invalidate the signature.
- **Future Registry Readiness** — Supports publishing artifacts to a global registry or internal enterprise repository.

## Specification

### Key Management

- Maintainers generate an Ed25519 key pair.
- The public key is distributed (e.g., in the GitHub repo, or via enterprise PKI).
- The private key is held securely by artifact creators (never distributed).

### Artifact Changes

At bundle time, the app optionally generates:

- **`manifest.sig`**: Ed25519 signature of the exact bytes of `manifest.json`.
- The signature is base64-encoded.

### Verification Changes

`verify-artifact.py` gains a new option:

```bash
python verify-artifact.py --verify-signature path/to/artifact/ public_key.pem
```

The tool checks:
1. Manifest hash validity (as before).
2. Signature validity (if `manifest.sig` exists).

### Viewer-Lite Changes

- On load, `viewer-lite.html` checks if `manifest.sig` exists.
- If present, it attempts to verify against a bundled or user-supplied public key.
- If signature verification fails, a red “Signature Invalid” banner is displayed.

## Migration Strategy

- Signing is **optional**.
- Unsigned artifacts remain valid under v1.0.
- Future versions of the standard may introduce a “signed-by-default” policy for official distributions.

## Backwards Compatibility

- Existing artifacts without `manifest.sig` remain fully valid.
- Tools (`verify-artifact.py`, `viewer-lite.html`) will treat missing signatures as “unsigned” but not as errors.

## Alternatives Considered

- **PGP/GPG**: Too heavy, dependency-laden, and historically complex.
- **RSA/ECDSA**: Larger key sizes, slower verification, less modern.
- **No signing**: Leaves authenticity unresolved.

Ed25519 offers the best trade-off: small keys, fast verification, strong modern security.

## Risks

- Key management burden: contributors must safeguard private keys.
- False sense of security if public key distribution is not well-managed.
- Complexity: adds cryptographic dependency to verification tools.

## References

- [RFC 8032: Edwards-Curve Digital Signature Algorithm (EdDSA)](https://datatracker.ietf.org/doc/html/rfc8032)
- [libsodium Ed25519 Documentation](https://libsodium.gitbook.io/doc/public-key_cryptography/public-key_signatures)

## Decision

Pending community discussion.

Approval requires 1 maintainer review and community consensus (minimum 1 week open discussion).
