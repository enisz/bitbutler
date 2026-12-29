# Java, and a place for the Android SDK. Used by scripts/android-apk.mjs.
FROM eclipse-temurin:21-jdk

ENV ANDROID_HOME=/opt/android-sdk

# These lines accept the license of the Android SDK (https://developer.android.com/studio/terms),
# as `sdkmanager --licenses` did. The Android plugin of Gradle then downloads the platform and the
# build tools that the project asks for, so there are no versions to keep in step here.
RUN mkdir -p "$ANDROID_HOME/licenses" \
  && printf '%s\n' \
    8933bad161af4178b1185d1a37fbf41ea5269c55 \
    d56f5187479451eabf01fb78af6dfcb131a6481e \
    24333f8a63b6825ea9c5514f83c2829b004d1fee \
    > "$ANDROID_HOME/licenses/android-sdk-license"
