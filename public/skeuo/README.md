# DVCC-2012 正交测绘

板面使用 2200 × 1620 的 SVG 平面，原点在左上角，向右、向下为正。成品底板是纯矢量 `vector-panel.svg`，照片只用于测绘。底板与交互件共用同一坐标系。

## 标定

三张近照 IMG20261224195941、IMG20261224195944、IMG20261224195946 分别覆盖左、中、右区。以板框与竖直分区线的交点为基准，每个区域独立计算四点单应矩阵，投影到 y=65、1545 和 x=34、675、1394、2165 的正交平面。分区与元件位置参考校正平面上的丝印、焊盘和封装。立体元件仍有视差，坐标为估计值，单位为图面坐标。

阵列的水平位置按列序号做最小二乘拟合，垂直位置取同行中心高度。主开关与主灯、KD 与 LD/LZD、UA 与 LK/LuA 共用列坐标。MK 与 LMD 用三组独立字节共同拟合组距和位距，保留每八位之间的间隙。两位数码管共用高度，黑色面片顶边放在 y=515，留出上方控制灯的丝印。

## 数据

- `map.json` 的 `switches[].rect` 是 [左, 上, 宽, 高]，表示金属面片、按钮或跳线的交互区域。`photo` 记录参考照片中的位置，实际电平由仿真器提供。
- `leds[].center` 为 [横坐标, 纵坐标]，`radius` 为半径。`lzd:i` 表示低字节 LZD0–7，`lzdh:i` 表示 LZD8–15。`mk:i` 与 `lmd:i` 对应板上的 MK、LMD 第 i+1 位。
- `digits.hi` 和 `digits.lo` 分别对应左、右黑色玻璃面片。`segments` 是按 a–g 排列的七组绝对坐标多边形。
- `layout.json` 包含板框、分区、芯片、其他器件、丝印和上述交互坐标。芯片用轴对齐外框，丝印及散件用 SVG 的锚点，旋转角以度为单位。位号及型号来自图面标注，模糊处存在推定。铜箔走线为视觉示意，电路连接由仿真模块定义。

## 重新生成

在项目根目录依次执行下列命令。测量点已存入脚本，重新生成无需读取照片。

    uv run --with numpy --with opencv-python-headless python tools/skeuo_assets.py --map-only
    uv run python tools/vector_panel.py
    uv run --with numpy --with opencv-python-headless python tools/skeuo_assets.py

最后一步同时检查 ID 数量、元件边界、阵列共线、位距、旋转角和笔段范围。
