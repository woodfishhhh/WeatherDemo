# WeatherDemo Formal Invariants & Proofs

本文档列出 WeatherDemo 核心数据层、单位换算、URL 编解码与 SVG 图表几何引擎的隐式不变量，给出形式化证明（或反例与修复记录），并映射到 `fast-check` 属性测试。

---

## 1. 城市等价关系与去重合并（`locationKeys.ts`）

### 1.1 历史反例（已复现并修复）

旧版 `src/features/locations/utils/locationKeys.ts` 将 `isSameSavedCity(left, right)` 定义为：

$$
\text{same}_{\text{old}}(x, y) \iff \text{aliases}(x) \cap \text{aliases}(y) \neq \emptyset
$$

该二元关系**不满足传递性**。最小反例：

- $A = \{\text{locationId}: 1,\; \text{coords}: (39.90, 116.40)\}$
- $B = \{\text{coords}: (39.90, 116.40),\; \text{adcode}: 110100\}$
- $C = \{\text{adcode}: 110100,\; \text{locationId}: 2\}$

此时：
- $\text{same}_{\text{old}}(A, B) = \text{true}$（共享 `coords`）
- $\text{same}_{\text{old}}(B, C) = \text{true}$（共享 `adcode`）
- $\text{same}_{\text{old}}(A, C) = \text{false}$（交集为空）

在顺序遍历去重 `normalizeSavedCities` 中，输入 $[A, B, C]$ 输出 **1 座城市**，而输入 $[A, C, B]$ 输出 **2 座城市**，直接破坏了置换不变性；此外旧版 `mergeSavedCityRecords(existing, incoming)` 使用 `existing.field || incoming.field`，不满足交换律，且独立合并 `latitude`/`longitude` 与 `province`/`city` 可能在两个记录之间**凭空拼出原记录均不存在的别名（嵌合别名）**，破坏幂等性。

### 1.2 规范键等价关系证明（自反性 / 对称性 / 传递性）

定义全函数规范投影 $k: \text{SavedCity} \to \Sigma^*$，按确定优先级选取首个非空别名：

$$\text{locationId} \succ \text{adcode} \succ \text{coords} \succ \text{name}(\text{province}::\text{city}) \succ \text{id}$$

定义单对等价判定：

$$
x \sim_k y \iff k(x) = k(y)
$$

**证明：**
1. **自反性**：对任意 $x$，$k(x) = k(x) \implies x \sim_k x$。
2. **对称性**：$k(x) = k(y) \implies k(y) = k(x)$，故 $x \sim_k y \implies y \sim_k x$。
3. **传递性**：$k(x) = k(y) \land k(y) = k(z) \implies k(x) = k(z)$，故 $x \sim_k y \land y \sim_k z \implies x \sim_k z$。$\blacksquare$

### 1.3 并查集传递闭包与半格归约（置换不变性 / 结合律 / 幂等性）

对任意有限列表 $L = [x_1, \dots, x_n]$，构造别名无向图 $G(L) = (V, E)$，其中 $(i, j) \in E \iff \text{aliases}(x_i) \cap \text{aliases}(x_j) \neq \emptyset$。使用带路径压缩与按秩合并的并查集（Union-Find）求连通分量，记 $i \sim_L^* j \iff \text{find}(i) = \text{find}(j)$。

- **传递闭包等价性**：$\sim_L^*$ 是图连通关系，恒满足自反、对称与传递性。上述反例 $[A, B, C]$ 在任意 $3! = 6$ 种排列下均归入同一连通分量。
- **单记录合并构成交换幂等半格（Join-Semilattice）**：
  在 `mergeSavedCityRecords(a, b)` 中，每个独立标量字段（`id`, `locationId`, `adcode`, `timezone`, `country`, `countryCode`）采用以 `undefined` 为底元 $\bot$ 的字典序最小归约 $\min_{\prec}$；复合别名字段 `(province, city)` 与 `(latitude, longitude)` 作为**原子对**整体选取（分别按名称更长优先+字典序、以及先纬度后经度的二元组全序，并拒绝含逗号或非有限数字的畸形坐标以消除分隔符歧义）。对于不含任何显式别名的直接输入记录，并查集使用 `fallback:${province}::${city}` 兜底键确保重复空别名记录仍满足去重幂等。
  对任意全序上的 $\max / \min$ 运算，均有：
  - 交换律：$\text{merge}(a, b) = \text{merge}(b, a)$
  - 结合律：$\text{merge}(\text{merge}(a, b), c) = \text{merge}(a, \text{merge}(b, c))$
  - 幂等律：$\text{merge}(a, a) = a$（对已规范化记录）

- **去重函数 `dedupeSavedCities` 置换不变性证明**：
  对任意排列 $\pi \in S_n$，无向图 $G(\pi(L))$ 与 $G(L)$ 同构且具有完全相同的连通分量集合 $\{C_1, \dots, C_m\}$。因 `mergeSavedCityRecords` 满足交换律与结合律，每个分量 $C_r$ 的归约结果 $m_r = \bigoplus_{x \in C_r} x$ 与遍历顺序无关；最后按全序键 `compareMergedOrder` 排序，故：
  $$\forall \pi \in S_n,\quad \text{dedupe}(\pi(L)) = \text{dedupe}(L) \qquad \blacksquare$$

- **去重函数 `dedupeSavedCities` 幂等性证明**：
  由于 `(province, city)` 与 `(latitude, longitude)` 均作为原子对从分量内某条真实记录整体选取，任何归约产物 $m_r$ 的每个别名都必然来源于 $C_r$ 中至少一条原记录，即：
  $$\text{aliases}(m_r) \subseteq \bigcup_{x \in C_r} \text{aliases}(x)$$
  因不同连通分量 $C_r \neq C_s$ 的别名并集两两不相交，故 $\text{aliases}(m_r) \cap \text{aliases}(m_s) = \emptyset$。二次执行 `dedupe` 时新图无边，每个分量仍是单点且有序，因此：
  $$\text{dedupe}(\text{dedupe}(L)) = \text{dedupe}(L) \qquad \blacksquare$$

- **多源列表合并结合律与边界说明**：
  在无冲突别名域（同一城市不携带相互冲突的同维度 ID）中，归约不丢失任何别名，因此
  $$\text{dedupe}(\text{dedupe}(A \mathbin{\Vert} B) \mathbin{\Vert} C) = \text{dedupe}(A \mathbin{\Vert} \text{dedupe}(B \mathbin{\Vert} C))$$
  若存在冲突同维度 ID（如 $X=\{\text{id}:1,\text{loc}:1\}, Y=\{\text{id}:1,\text{loc}:2\}, Z=\{\text{id}:3,\text{loc}:2\}$），阶段性有损归约会丢弃较劣的冲突 `loc:2`，导致分步折叠不结合；因此多源合并应先取并集再执行一次并查集闭包。

> 对应属性测试：`src/features/locations/utils/__tests__/locationKeys.invariants.spec.ts`

---

## 2. 温度单位换算往返误差有界性（`useWeatherDisplayPreferences.ts`）

定义线性双射：

$$
f(c) = \frac{9}{5} c + 32, \qquad f^{-1}(F) = \frac{5}{9}(F - 32)
$$

### 2.1 连续浮点往返界
在 IEEE-754 双精度浮点下，对任意 $c \in [-100, 100]$：
$$|f^{-1}(f(c)) - c| \le 10^{-12}$$

### 2.2 整数展示往返精确性定理（0 误差）
设 $c \in \mathbb{Z}$ 为整数摄氏温度，UI 展示为四舍五入整数华氏温度 $\hat{F} = \text{round}(f(c))$，写 $\hat{F} = f(c) + \varepsilon$，其中 $|\varepsilon| \le \frac{1}{2}$。则逆映射回摄氏温度满足：

$$
\left|f^{-1}(\hat{F}) - c\right| = \frac{5}{9}|\varepsilon| \le \frac{5}{18} \approx 0.2778 < \frac{1}{2}
$$

由于 $c$ 为整数且误差严格小于 $0.5$，再次取整必精确还原原值：

$$
\forall c \in \mathbb{Z},\quad \text{round}\!\left(f^{-1}\!\left(\text{round}(f(c))\right)\right) = c \qquad \blacksquare
$$

> 对应属性测试：`src/features/weather/utils/__tests__/weatherProperties.spec.ts`

---

## 3. SVG 图表坐标映射单调有界无 `NaN`（`svgChartGeometry.ts`）

设画布尺寸为 $(W, H)$，内边距 $(p_t, p_r, p_b, p_l)$，内部宽高 $W_{\text{in}} = \max(W - p_l - p_r, 1)$，$H_{\text{in}} = \max(H - p_t - p_b, 1)$。

### 3.1 X 轴映射 `mapIndexToX(i, n, box)`
- 当 $n \le 1$（空集或单点）：返回 $p_l + W_{\text{in}} / 2$，避免除以 $n - 1 = 0$。
- 当 $n \ge 2$：将 $i$ 钳制到 $[0, n - 1]$，返回 $p_l + \frac{i}{n - 1} W_{\text{in}}$。
- **不变量**：
  1. 有界无 `NaN`：$\forall i, n,\; x(i) \in [p_l, W - p_r] \land \text{isFinite}(x(i))$。
  2. 严格单调（舍入精度内不降）：$\forall 0 \le i < j < n,\; x(i) \le x(j)$（且 $W_{\text{in}} \ge n$ 时严格 $x(i) < x(j)$）。

### 3.2 Y 轴映射 `mapValueToY(v, domain, box)`
设有效值域 $[v_{\min}, v_{\max}]$，跨度 $\Delta = v_{\max} - v_{\min}$。
- 当 $\Delta = 0$（全等值/单点）或 $\Delta$ 非有限或 $v$ 非有限：返回垂直中线 $p_t + H_{\text{in}} / 2$，彻底消除零跨度除零与 `NaN`。
- 当 $\Delta > 0$：将归一化比例 $r = \text{clamp}((v - v_{\min}) / \Delta, 0, 1)$ 映射到 $(H - p_b) - r \cdot H_{\text{in}}$。
- **不变量**：
  1. 有界无 `NaN`：$\forall v,\; y(v) \in [p_t, H - p_b] \land \text{isFinite}(y(v))$。
  2. 反单调保序（SVG 纵轴向下）：$\forall v_1 \le v_2 \in [v_{\min}, v_{\max}],\; y(v_1) \ge y(v_2)$。$\blacksquare$

> 对应属性测试：`src/components/charts/__tests__/svgChartGeometry.spec.ts`

---

## 4. URL `?cities=` 编解码往返、极端气象载荷与运行时边界加固

1. **URL 编解码往返与严格输入上界**（`shareableWorkspaceUrl.ts`）：对任意合法规范 token 列表 $L$（去重、长度 $\le 4$、单 token 匹配 `^[A-Za-z0-9_.:-]{1,64}$`、编码总长 $\le 512$），满足：
   $$\text{decode}(\text{encode}(L)) = L$$
   对任意超过 512 字符的畸形 query、超过 64 字符的单 token、非法字符、畸形 `%` 编码或重复项，`decode(s)` 永不抛异常且拒绝超界输入，满足幂等与上界 $|\text{decode}(s)| \le 4$。
2. **极端/残缺气象载荷容错**（`qweather.mappers.ts` & `weatherIntelligence.ts`）：对任意缺失字段、空数组、`NaN`/`Infinity` 或超界数值，归一化器要么返回结构完整无 `undefined`/`NaN` 的对象，要么抛出带精确 `dataset` 与 `code = "invalid-payload"` 的 `QWeatherAdapterError`，永不产生未捕获运行时崩溃。
3. **存储配额、懒加载与 XML 1.0 健壮性加固（R1 审计闭环）**：
   - **分享链接与已有收藏共存**（`useWorkspaceDashboard.ts`）：`?cities=` 中未收藏的城市通过 `pendingSharedIds` 保护并临时解析至 `sharedUrlCities`，不覆盖本地收藏夹且不会被 `pruneLocationIds` 或异步 `loadSavedCities()` 竞态清空。
   - **持久化 SWR 淘汰与 `sessionStorage` 降级**（`qweather.ts`）：过期条目在读路径同步清除磁盘键，写路径按 `MAX_DISK_SWR_ENTRIES = 60` 淘汰过期与最早过期的条目并在 `QuotaExceededError` 时清理重试；`getAirQuality` 的 `sessionStorage` 读写全程 `try/catch` 兜底，401 + 满配额下仍返回 `{ status: "unavailable" }`。
   - **安全持久化与懒加载重试**（`persistence.ts`、`workspace.ts`、`firebase.ts`）：全部 `localStorage` 与 `document.cookie` / `decodeURIComponent` 均加异常兜底；Firebase 动态加载 Promise 在 reject 时清空缓存指针允许后续重试。
   - **明信片 XML 1.0 合法性与导出容错**（`swissPostcard.ts`、`useCityWeatherView.ts`）：剥离全部 XML 1.0 非法控制字符（`0x00–0x08`, `0x0B`, `0x0C`, `0x0E–0x1F`, `0xFFFE–0xFFFF`）；PNG/SVG 导出加 `try/catch` 可读错误提示并净化文件名；SVG 悬停坐标按绘图区 `[padding.left, width - padding.right]` 精确映射。

> 对应属性与回归测试：`src/features/weather/utils/__tests__/weatherProperties.spec.ts`、`src/features/locations/utils/__tests__/locationKeys.invariants.spec.ts`、`src/features/workspace/composables/__tests__/useWorkspaceDashboard.spec.ts`、`tests/e2e/four-pillars-features.spec.ts`
