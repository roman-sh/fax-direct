# /// script
# requires-python = ">=3.11"
# dependencies = ["pyhanko==0.38.2", "cryptography==50.0.2"]
# ///
"""Render and sign a local receipt without sending files to a service."""

import argparse
import base64
from datetime import datetime, timedelta, timezone
from pathlib import Path
import os
import secrets
import subprocess
import tempfile

from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.hazmat.primitives.serialization import pkcs12
from cryptography.x509.oid import NameOID
from pyhanko import stamp
from pyhanko.pdf_utils.incremental_writer import IncrementalPdfFileWriter
from pyhanko.sign import fields, signers


ROOT = Path(__file__).resolve().parent
PRIVATE = ROOT / ".private"
IDENTITY = PRIVATE / "receipt-signing-identity.p12"
PASSWORD = PRIVATE / "signing-password.txt"
CERTIFICATE = ROOT / "signing-certificate.pem"
CHROME = Path("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome")


def save_private(path, content):
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(fd, "wb") as stream:
        stream.write(content)


def create_identity():
    if IDENTITY.exists() or PASSWORD.exists() or CERTIFICATE.exists():
        raise SystemExit("Signing identity already exists. Reuse it; do not replace it.")
    PRIVATE.mkdir(mode=0o700, exist_ok=True)
    PRIVATE.chmod(0o700)
    now = datetime.now(timezone.utc)
    key = rsa.generate_private_key(public_exponent=65537, key_size=4096)
    name = x509.Name([
        x509.NameAttribute(NameOID.COUNTRY_NAME, "IL"),
        x509.NameAttribute(NameOID.ORGANIZATION_NAME, "Fax Direct"),
        x509.NameAttribute(NameOID.COMMON_NAME, "רומן שמיגלסקי"),
        x509.NameAttribute(NameOID.SERIAL_NUMBER, "317074136"),
        x509.NameAttribute(NameOID.EMAIL_ADDRESS, "support@fax.direct"),
    ])
    cert = (
        x509.CertificateBuilder()
        .subject_name(name).issuer_name(name).public_key(key.public_key())
        .serial_number(x509.random_serial_number())
        .not_valid_before(now - timedelta(minutes=5))
        .not_valid_after(now + timedelta(days=3 * 365))
        .add_extension(x509.BasicConstraints(ca=False, path_length=None), critical=True)
        .add_extension(x509.KeyUsage(
            digital_signature=True, content_commitment=True,
            key_encipherment=False, data_encipherment=False, key_agreement=False,
            key_cert_sign=False, crl_sign=False, encipher_only=None, decipher_only=None,
        ), critical=True)
        .add_extension(x509.SubjectKeyIdentifier.from_public_key(key.public_key()), critical=False)
        .add_extension(x509.SubjectAlternativeName([
            x509.RFC822Name("support@fax.direct"),
        ]), critical=False)
        .sign(key, hashes.SHA256())
    )
    password = secrets.token_urlsafe(48).encode("ascii")
    identity = pkcs12.serialize_key_and_certificates(
        b"Fax Direct receipt signing", key, cert, None,
        serialization.BestAvailableEncryption(password),
    )
    save_private(IDENTITY, identity)
    save_private(PASSWORD, password + b"\n")
    with CERTIFICATE.open("xb") as stream:
        stream.write(cert.public_bytes(serialization.Encoding.PEM))
    print("Created local self-signed identity: RSA-4096 / SHA-256, valid for three years.")
    print("The encrypted identity and its password are in receipts/.private/; neither is printed.")


def render(html, output, profile):
    result = subprocess.run([
        str(CHROME), "--headless", "--disable-gpu", "--disable-background-networking",
        "--no-first-run", "--no-default-browser-check", "--no-pdf-header-footer",
        f"--user-data-dir={profile}", f"--print-to-pdf={output}", html.as_uri(),
    ], capture_output=True, timeout=60)
    if result.returncode or not output.exists():
        raise SystemExit("Chrome could not render the local PDF: " + result.stderr.decode(errors="replace")[-600:])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--create-identity", action="store_true")
    parser.add_argument("--final", action="store_true", help="Sign an explicitly approved final receipt instead of a draft.")
    parser.add_argument("--input", type=Path, default=ROOT / "receipt-0027-draft.html")
    parser.add_argument("--output", type=Path, default=ROOT / "receipt-0027-signed-draft.pdf")
    args = parser.parse_args()
    if args.output.exists():
        raise SystemExit("Output already exists. Choose a new filename; signed PDFs are not overwritten.")
    if not CHROME.is_file():
        raise SystemExit("Google Chrome is required for local HTML-to-PDF rendering.")
    source = args.input.resolve()
    if not source.is_file():
        raise SystemExit("Receipt HTML input is missing.")
    if args.final and ("טיוט" in source.read_text(encoding="utf-8") or "טרם הונפקה" in source.read_text(encoding="utf-8")):
        raise SystemExit("Final receipt input still contains draft wording.")
    if args.create_identity:
        create_identity()
    if not IDENTITY.is_file() or not PASSWORD.is_file():
        raise SystemExit("Signing identity is missing. Use --create-identity once to create it.")
    signer = signers.SimpleSigner.load_pkcs12(
        str(IDENTITY), passphrase=PASSWORD.read_bytes().strip(),
    )
    if signer is None:
        raise SystemExit("Could not unlock the local signing identity.")
    with tempfile.TemporaryDirectory(prefix="fax-receipt-signing-", dir="/private/tmp") as tmp:
        temp = Path(tmp)
        # Chrome loads only embedded/local assets; the signing operation is offline.
        render(source, temp / "receipt.pdf", temp / "receipt-chrome")
        svg = base64.b64encode((ROOT / "digital-signature-seal.svg").read_bytes()).decode()
        seal_html = temp / "seal.html"
        seal_html.write_text(
            '<!doctype html><meta charset="utf-8"><style>'
            '@page{size:40mm 40mm;margin:0}html,body{margin:0;width:40mm;height:40mm}'
            'img{display:block;width:40mm;height:40mm}</style>'
            f'<img alt="Digitally signed" src="data:image/svg+xml;base64,{svg}">',
            encoding="utf-8",
        )
        render(seal_html, temp / "seal.pdf", temp / "seal-chrome")
        pdf_signer = signers.PdfSigner(
            signers.PdfSignatureMetadata(
                field_name="FaxDirectSignature", md_algorithm="sha256",
                name="רומן שמיגלסקי", contact_info="support@fax.direct",
                reason="Receipt 0027 - payment reference 111852326" if args.final else "Digitally signed receipt draft - not officially issued",
            ),
            signer=signer,
            stamp_style=stamp.StaticStampStyle.from_pdf_file(
                str(temp / "seal.pdf"), border_width=0,
            ),
            new_field_spec=fields.SigFieldSpec(
                "FaxDirectSignature", on_page=0, box=(48, 95, 150, 197),
            ),
        )
        signed = temp / "signed.pdf"
        with (temp / "receipt.pdf").open("rb") as inf, signed.open("wb") as outf:
            pdf_signer.sign_pdf(IncrementalPdfFileWriter(inf), output=outf)
        check = subprocess.run(
            ["pdfsig", "-nocert", "-no-ocsp", str(signed)], capture_output=True, text=True,
        )
        if check.returncode or "Signature Validation: Signature is Valid." not in check.stdout or "Total document signed" not in check.stdout:
            raise SystemExit("Signature verification failed; signed output was not published.")
        with args.output.open("xb") as outf:
            outf.write(signed.read_bytes())
        print("Verified SHA-256 signature covering the complete PDF.")
        print(f"Saved: {args.output.resolve()}")
        if not args.final:
            print("This is a signed draft, not a record of official receipt issuance.")


if __name__ == "__main__":
    main()
