# dvcc-c9jh-simulator

DVCC-2012 计算机组成原理实验箱的网页模拟器。

在线地址：https://fangtimmy.github.io/dvcc-c9jh-simulator/

![DVCC-2012 模拟器：左侧是指导书，右侧是实验箱面板](docs/screenshot.webp)

## 运行

需要 bun。

```
bun install
bun run dev        # http://127.0.0.1:5173
```

## 快捷键

H 指导书，1–9 选实验，C 示波器，M 微程序编程器，Space 单脉冲，R 连续运行。

## 目录

```
src/sim/       仿真内核、芯片模型、板子网表、微码、扩展外设
src/skeuo/     面板和各种界面
src/labs.ts    实验定义
src/store.ts   状态
public/skeuo/  面板 SVG 和坐标数据
tools/         生成面板用的 Python 脚本
docs/          手册和资料
```

## 参考资料

- [C9JH2014.6](docs/manuals/C9JH2014.6/C9JH2014.6.pdf)
