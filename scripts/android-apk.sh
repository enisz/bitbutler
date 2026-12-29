#!/bin/sh
# Runs in the container of android-apk.Dockerfile, started by android-apk.mjs. The project is
# read-only at /src: the build works on a copy, and leaves nothing behind but the APK in /out.
set -eu

android=packages/mobile/android
mkdir /work
cd /src
# The Android project and the plugins that it takes from node_modules, without old build output.
tar -c --exclude=build --exclude=.gradle --exclude=local.properties \
  package.json "$android" \
  $(sed -n "s|.*new File('../../../\(node_modules/[^']*\)').*|\1|p" "$android/capacitor.settings.gradle") |
  tar -x -C /work

cd "/work/$android"
sh ./gradlew assembleDeveloper --no-daemon --console=plain
cp app/build/outputs/apk/developer/*.apk /out/
# On Linux the APK would belong to root.
if [ -n "${HOST_OWNER:-}" ]; then chown "$HOST_OWNER" /out/bitbutler-developer-*.apk; fi
