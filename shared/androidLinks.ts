const PACKAGE = /^[A-Za-z][A-Za-z0-9_]*(?:\.[A-Za-z][A-Za-z0-9_]*)+$/;
const CERT = /^(?:[A-F0-9]{2}:){31}[A-F0-9]{2}$/;

export function androidLinkStatements(appIdInput?: string, fingerprintsInput?: string) {
  const packageName = appIdInput?.trim() ?? "";
  const input = fingerprintsInput?.trim() ?? "";
  if (!packageName && !input) return null;
  if (!PACKAGE.test(packageName) || packageName.startsWith("com.example.")) {
    throw new Error("POS_ANDROID_APPLICATION_ID must be the Android app's permanent package name.");
  }
  const fingerprints = [...new Set(input.split(/[,\s]+/).map((value) => value.toUpperCase()))];
  if (!fingerprints.length || fingerprints.length > 10 || fingerprints.some((value) => !CERT.test(value))) {
    throw new Error("POS_ANDROID_CERT_SHA256 must contain one or more SHA-256 certificate fingerprints (colon-separated bytes).");
  }
  return [
    {
      relation: ["delegate_permission/common.handle_all_urls"],
      target: { namespace: "android_app", package_name: packageName, sha256_cert_fingerprints: fingerprints },
    },
  ];
}
