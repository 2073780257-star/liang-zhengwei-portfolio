# HOMEFORM 账号与云端部署

## 已准备

- `cloud-config.js` 已填入项目 URL 和该项目的公开 anon key。旧版公开密钥应在正式运营前迁移为 Publishable key。密钥需配合数据库行级安全策略使用。
- `cloud-schema.sql` 创建每个账号独立的训练资料表、行级策略，并加入 Realtime 发布。
- `supabase/functions/delete-account/` 负责验证当前用户身份并删除其账号。关联训练资料通过外键级联删除。

## Supabase 配置

1. 在项目 SQL 编辑器运行 `cloud-schema.sql`。已经成功运行时可保留现状。
2. 在 Authentication 的邮件登录设置中启用邮箱密码登录。在 URL Configuration 的 Site URL 填入 `https://2073780257-star.github.io/liang-zhengwei-portfolio/homeform/`，并将该地址和 `com.homeform.app://auth-callback` 加入 Additional Redirect URLs。安卓验证邮件需在发起注册或重置的同一台设备上打开。
3. 部署删除账号函数。已安装并登录 Supabase CLI 时执行 `supabase functions deploy delete-account --project-ref hubljkrddowgwhuqaier --no-verify-jwt`。函数内部使用 Supabase Auth 验证 Bearer token 后仅删除该用户。也可在 GitHub Actions 配置仓库 Secret `SUPABASE_ACCESS_TOKEN` 后手动运行 **Deploy HOMEFORM account deletion**。访问令牌只存于服务端或 GitHub Secrets。
4. 发布 `homeform/` 到现有 GitHub Pages 网站。公开隐私页面为 `homeform/privacy.html`。确认联系邮箱适合接收隐私请求。
5. 用两个账号和两台设备验证注册邮件、登录、密码重置、资料隔离、实时同步和账号删除。删除验证应使用专门的测试账号。
6. 完成签名配置后构建 Android 安装包，按 `android-app/RELEASE.md` 准备商店资料。

## 数据行为

训练计划、偏好、收藏和已保存记录随账号同步。摄像头画面与姿态关键点留在设备。实时同步需要网络，离线修改会在恢复连接后尝试同步。当前按字段采用最后写入覆盖，跨设备同时修改可能发生覆盖。

## 安全说明

不要将 `service_role`、secret key、数据库密码或管理访问令牌写入网页、APK 或公开仓库。公开 anon key 的权限依赖数据库行级策略。删除账号服务部署完成前，删除入口无法执行云端删除。
