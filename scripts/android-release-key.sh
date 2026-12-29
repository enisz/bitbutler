#!/usr/bin/env bash
# Creates the key that signs the Android releases and stores it in the repository secrets.
# Run it in Git Bash: bash scripts/android-release-key.sh
# If the key file already exists, only the upload runs, which also restores lost secrets.
set -euo pipefail
export MSYS_NO_PATHCONV=1
# In other locales the range of allowed characters below follows the alphabet and refuses letters.
export LC_ALL=C.UTF-8

REPO=enisz/bitbutler
FILE=bitbutler-release.p12
SHOWN=$(cygpath -w "$HOME/$FILE" 2>/dev/null || echo "$HOME/$FILE")
cd "$HOME"

echo "To paste a password in Git Bash, use the right mouse button or Shift+Insert, not Ctrl+V."

gh auth status >/dev/null || { echo "Sign in first: gh auth login"; exit 1; }
SECRETS=$(gh secret list --repo "$REPO")

TMP=
TERMINAL=$(stty -g 2>/dev/null || true)
cleanup() {
  [ -z "$TERMINAL" ] || stty "$TERMINAL"
  [ -z "$TMP" ] || rm -rf "$TMP"
}
trap cleanup EXIT

# Shows a star for every character, so that typing and pasting can be seen to work.
read_password() {
  local char
  REPLY=
  printf '%s: ' "$1"
  [ -z "$TERMINAL" ] || stty -echo -icanon -iexten min 1 time 0
  while IFS= read -rsn1 char && [ -n "$char" ] && [ "$char" != $'\r' ]; do
    case $char in
      $'\177' | $'\b') [ -z "$REPLY" ] || { REPLY=${REPLY%?}; printf '\b \b'; } ;;
      [[:cntrl:]]) ;;
      *) REPLY+=$char; printf '*' ;;
    esac
  done
  [ -z "$TERMINAL" ] || stty "$TERMINAL"
  echo
}

if [ -e "$FILE" ]; then
  echo "Using the existing key: $SHOWN"
  read_password "Password of the key"
  export KEY_PASSWORD=$REPLY
else
  if grep -q ANDROID_KEYSTORE <<<"$SECRETS"; then
    echo "The repository already has a key, but $SHOWN is missing."
    echo "Restore the file from your backup. With a new key nobody could update the installed app."
    exit 1
  fi
  read_password "New password (at least 12 characters, without accents)"
  export KEY_PASSWORD=$REPLY
  if [ ${#KEY_PASSWORD} -lt 12 ] || [[ $KEY_PASSWORD == *[^\ -~]* ]]; then
    echo "The password is too short, or has a letter that is not allowed."
    exit 1
  fi
  read_password "The same password again"
  [ "$REPLY" = "$KEY_PASSWORD" ] || { echo "The two passwords differ."; exit 1; }

  TMP=$(mktemp -d "$HOME/.bitbutler-key.XXXXXX")
  cd "$TMP"
  # The private key is encrypted with the password in every file it is written to.
  openssl req -x509 -newkey rsa:4096 -sha256 -days 36500 -subj "/CN=BitButler" \
    -keyout key.pem -out cert.pem -passout env:KEY_PASSWORD 2>/dev/null
  openssl pkcs12 -export -name bitbutler -inkey key.pem -in cert.pem -out key.p12 \
    -keypbe AES-256-CBC -certpbe AES-256-CBC -macalg sha256 \
    -passin env:KEY_PASSWORD -passout env:KEY_PASSWORD
  cd "$HOME"
  mv "$TMP/key.p12" "$FILE"
  echo "Created: $SHOWN"
fi

CERT=$(openssl pkcs12 -in "$FILE" -nokeys -passin env:KEY_PASSWORD 2>/dev/null) ||
  { echo "The password does not open the key."; exit 1; }

base64 -w0 "$FILE" | gh secret set ANDROID_KEYSTORE_BASE64 --repo "$REPO"
printf '%s' "$KEY_PASSWORD" | gh secret set ANDROID_KEYSTORE_PASSWORD --repo "$REPO"

echo
openssl x509 -noout -fingerprint -sha256 <<<"$CERT"
echo
echo "Done. Now back up both the file and the password, for example in a password manager:"
echo "  $SHOWN"
echo "GitHub never shows them again, and a lost key cannot be replaced."
