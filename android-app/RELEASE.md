# HOMEFORM 正式版发布

## 发布前

1. 按 `homeform/CLOUD_SETUP.md` 配置邮箱登录、网站与安卓回跳地址，并部署账号删除函数。当前本地已配置项目 URL 和公开 anon key。
2. 将更新后的 `homeform/` 发布到现有网站。使用不同账号和设备检查登录、密码重置、训练记录同步及账号隔离。
3. 核对公开隐私页面、账号删除入口和后台删除流程。发布渠道需要的隐私声明必须与实际数据处理一致。
4. 在不同安卓手机检查摄像头授权、识别、语音、断网恢复和屏幕适配。

## 签名构建

正式版包名为 `com.homeform.app`，目标版本为 Android API 36。构建需要由应用所有者保管的签名密钥。请备份密钥及密码，后续更新需要使用同一签名或对应的商店签名流程。

本地构建时设置以下环境变量后执行 `gradle :app:assembleRelease :app:bundleRelease`。

- `HOMEFORM_RELEASE_STORE_FILE` 为密钥库的绝对路径
- `HOMEFORM_RELEASE_STORE_PASSWORD` 为密钥库密码
- `HOMEFORM_RELEASE_KEY_ALIAS` 为密钥别名
- `HOMEFORM_RELEASE_KEY_PASSWORD` 为密钥密码

GitHub Actions 的 Build signed HOMEFORM release 工作流需要在仓库 Secrets 中设置 `HOMEFORM_RELEASE_STORE_BASE64`（密钥库文件的 Base64）、`HOMEFORM_RELEASE_STORE_PASSWORD`、`HOMEFORM_RELEASE_KEY_ALIAS`、`HOMEFORM_RELEASE_KEY_PASSWORD`。配置后手动运行工作流可获取签名 APK 和 AAB。工作流缺少签名配置时会停止。

## 渠道

Google Play 需准备商店资料、隐私政策、数据安全和健康应用声明，并按开发者账号类型完成测试。中国大陆分发需按适用要求办理 APP 备案并核对各应用商店规则。
