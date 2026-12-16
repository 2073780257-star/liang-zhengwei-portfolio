# HOMEFORM 更新检查

「我的」提供手动检查，应用启动及回到前台时也会检查。网页版本来自
`release-info.json`，与 `update-tools.js` 中的 `webVersion` 比较。
发布网页时同时更新这两个版本号、更新说明和修改过的脚本缓存版本。

安卓端读取应用提供的版本号，并从公开仓库读取 `android-release.json`。
仅接受本仓库 GitHub Releases 或 `homeform/downloads/HOMEFORM-X.Y.Z.apk` 的公开地址。
无正式发布时不会提供虚构的下载链接。下载和安装由用户自行完成。

## 发布安卓正式版

1. 增加 `android-app/app/build.gradle.kts` 中的 `versionCode` 和
   `versionName`。正式版须始终使用相同的签名密钥。
2. 在 GitHub 仓库设置中配置 `HOMEFORM_RELEASE_STORE_BASE64`、
   `HOMEFORM_RELEASE_STORE_PASSWORD`、`HOMEFORM_RELEASE_KEY_ALIAS` 和
   `HOMEFORM_RELEASE_KEY_PASSWORD` Actions secrets。妥善备份签名密钥。
3. 手动运行 Build signed HOMEFORM release 工作流，下载签名产物。
4. 由发布者在 GitHub Releases 创建 `homeform-vX.Y.Z`，上传
   `HOMEFORM-X.Y.Z.apk`。验证公开下载地址可用后，手动更新
   `android-release.json` 的 version、apkUrl 和 notes，并提交到 main。
5. 已安装正式版的用户可在「我的」检查并下载更高版本。测试版使用独立
   applicationId，无法覆盖正式版，也无法由正式版覆盖。

也可在 Windows 本机签名。下载构建工作流的 unsigned APK 和 apksigner 工具，
将工具放在本机签名目录。使用 `scripts/sign-android.ps1` 指定 Java、未签名 APK
和输出路径。将通过验证的 APK 放入 `homeform/downloads`，更新清单并提交。
签名密钥和密码只保存在本机签名目录，须另行安全备份。Windows DPAPI 密码文件
与当前 Windows 账户绑定，迁移时需使用备份的密钥和密码。

检查会向 GitHub Pages 和公开仓库文件服务请求版本信息，不发送账号资料。
