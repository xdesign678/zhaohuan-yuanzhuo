# G3 防虚假通过测试合同

必须覆盖：

1. 两个空目录 fresh 构建、反转输入顺序、不同 TZ/LANG，完整树字节一致。
2. 无变化、改一帧、删一帧、重命名、修改后还原的 incremental 与 fresh 完整树一致，禁止旧文件残留。
3. 帧后、atlas 后、pack 前、index 前、rename 时 failpoint 与强杀，正式树哈希不变。
4. 不同分片并发保留双方；同分片只允许同内容幂等或冲突；过期 base revision 拒绝。
5. 原始 JSON 重复属性、跨分片重复键、safeName/大小写/路径碰撞全部在解析/合并前失败。
6. anchor 缺字段、非有限值、epsilon 越界；event 缺帧/重复；rect 四边越界、重叠、零尺寸、截断 WebP、全透明 rect 全部失败。
7. 洋红边、半透明 halo、非零 alpha 的隐藏 RGB、跨格桥接、主体触边、未声明卫星组件失败；检查最终 PNG 与 WebP。alpha 为 0 的 RGB 按浏览器预乘 alpha 语义等价，但 alpha 本身必须逐字节一致。
8. 404、断连、200 HTML、decode 失败、hash/尺寸/MIME 不符进入统一 verdict；故意阻断必须证明 pixel 绘制发生。
9. 每个预算测试阈值与阈值+1；统计传输、解码、请求、分片和峰值。
10. 从固定 G2 commit/golden 在空目录复构 96 帧、7 图集、pack 和报告，禁止测试中刷新 golden。

所有负例先证明未变异 fixture 可 PASS，再证明单一 mutation 使 CLI 非零退出并给稳定错误码。skip/todo/超时/空样本/证据缺失均 FAIL；mutation kill rate 必须 100%。
