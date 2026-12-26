# 参与开发

本项目欢迎中文和英文的 Issue 与 Pull Request。普通问题请附最小合成样例，安全问题请使用 [私密报告](SECURITY.md)。

1. 先读 [构建步骤](BUILD.md) 与 [模块说明](docs/architecture.md)。在新分支上集中修改一个行为，避免把上游依赖升级和业务修改混在一起。
2. 在源码之外建立新构建目录，执行 `tools/prepare.py` 和 `tools/activate.ps1`，再运行 `& $env:WB_NODE tools/smoke.mjs`。改动涉及浏览器、桌面或原生宿主时，请加入对应回归或可重复的人工检查说明。
3. 新例子应使用虚构数据。不要提交现场日志、运行库、个人会话、含凭据的地址、实际项目材料或本机绝对路径。新增依赖需说明来源、许可和打包影响。
4. PR 中说明使用场景、变化、验证方式、仍未验证的部分。涉及长记录时请注明样本轮数、并发数、测量起止点与进程统计方式。涉及权限时说明对既有配置和失败恢复的影响。

提交到本项目的贡献依照 [Apache-2.0](LICENSE) 中的贡献条款处理。第三方文件保留原许可。请确保有权提交你的贡献。

## English

Use synthetic fixtures. Follow [BUILD.md](BUILD.md), make a focused change on a branch and include verification steps. Document new permissions and dependency licenses. Never put private project data in a pull request or issue. Use the [security reporting process](SECURITY.md) for sensitive findings. Original contributions are accepted under the Apache-2.0 terms.
