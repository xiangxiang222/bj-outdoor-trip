function validateLegalBundle(value) {
  if (!value || ["draft", "published"].indexOf(value.status) < 0 ||
      typeof value.version !== "string" || !value.version || !Array.isArray(value.documents) ||
      !["privacy", "terms"].every((id) => value.documents.some((doc) => doc.id === id && Array.isArray(doc.sections)))) {
    throw new Error("协议信息暂不可用，请重试");
  }
  return value;
}

function legalGuardMessage(bundle, accepted) {
  if (!bundle) return "请先加载协议后再继续";
  if (bundle.reviewOnly) return "当前为审阅副本，请加载最新协议后再继续";
  if (accepted !== true) {
    return bundle.status === "draft"
      ? "请阅读说明并勾选同意处理登录所需的信息"
      : "请阅读并勾选同意用户服务协议和隐私政策";
  }
  return "";
}

function legalAuthPayload(bundle, accepted) {
  const message = legalGuardMessage(bundle, accepted);
  if (message) throw new Error(message);
  return bundle.status === "published" ? { legalConsent: { accepted: true, version: bundle.version } } : {};
}

module.exports = { validateLegalBundle, legalGuardMessage, legalAuthPayload };
