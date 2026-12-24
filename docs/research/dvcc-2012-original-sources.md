# DVCC 系列指导书与器材资料

核对日期为 2026 年 12 月 25 日。表中的文件均保留原始内容，SHA-256 和外部来源见[资料清单](sources/source-manifest.json)。

## 仓库中的手册

| 文件 | 来源 | 定位 |
| --- | --- | --- |
| [计组实验指导书.docx](../manuals/计组实验指导书.docx) | 课程下发的启东计算机厂 DVCC 系列删减版 | 目录列出 17 项实验，正文含实验一至七。实验六的图 3-8、3-9 给出分支与寄存器选择，实验七的图 3-13、表 3-6 给出控制流程和 25 个微码字。 |
| [C8JH 实验指导书](../manuals/C8JH-实验指导书.pdf) | [C8JHVirtualLab 收录的同系列 PDF](https://github.com/hellocheng37/C8JHVirtualLab/blob/main/references/manuals/C8JH_Experiment_Manual.pdf) | 19 页，6 项基础实验。第 16 页有数据通路和微程序流程图，第 17 页表 6.2 可与课程版表 3-6 逐字对读。 |
| [DVCC 仿真软件使用手册](../manuals/DvccSimulationEnvironment/dvcc%20使用手册.pdf) | [DvccSimulationEnvironment 项目原文件](https://github.com/HarleyEhrich/DvccSimulationEnvironment/blob/fdb082eb52c18a95015fc12058824345875cf038/handbook/dvcc%20使用手册.pdf)，[随附许可](../manuals/DvccSimulationEnvironment/LICENSE) | 第三方 Qt 仿真环境的 19 页手册。第 2.3 节 说明信号与微指令字段，第 2.4 节 说明 DVC、TXT 记录。 |

## 118 页全本（2026-12-25 存档）

[道客巴巴 p-5836902664017](https://www.doc88.com/p-5836902664017.html) 上传于 2016-04-29，是《组成原理实验箱 C9JH2014.6》的 118 页 DOC。原厂 DOC 文件没有公开可下载的副本：doc88 的 `.ebt` 分页在浏览器里由厂商 wasm 渲染到画布，站内文本层全部是占位符 `?`（`get_text_json` 返回 404），搜珍网登记的同名 doc 也需要登录。仓库存档了 118 页矢量 PDF（逆向 ebt/SWF 重建，字形轮廓与图形均为矢量）和 Vision OCR 全文，并对照页面图核对了实验八至十七的关键表格与程序：

- [全本矢量 PDF（118 页）](../manuals/C9JH2014.6/C9JH2014.6.pdf) · [页码对照与说明](../manuals/C9JH2014.6/README.md) · [OCR 全文](../manuals/C9JH2014.6/C9JH2014.6-ocr.txt)
- 实验八、九的教学数据卡 `C8JHE2`、`C8JHE3` 已与第 76–90 页原文核对；新增 `C8JHE4`（表 3-10，CIN/COUT，8255）、`C8JHE5`（表 3-12，CLR/LDA，8253）、`0809`、`0832`、`C8JHE6`（表 3-14，8212）、`RISC-E17`。
- 实验十、十一建立在实验九的复杂模型机上，用 24 位微码实现端口读写指令 CIN（`1110 R`，第二字节 D）与 COUT（`1111 R`，第二字节 D），8255/8253 的片选由扩展区 JP1 短路片选择，A0、A1、CS、RD、WR 接到 KZ 控制总线，数据总线经 8 芯排线接 BUS1。
- 实验十二、十三直接用实验十的 CIN/COUT 微码对 ADC0809（通道 0，单步采样）和 DAC0832 编程；实验十四是纯手动双端口 RAM（IDT7132）读写，不经微程序。
- 实验十五把实验七的 74LS181 运算器换成 EPM240 CPLD，手册给出完整 VHDL（`exin`、`lddr1/2`、`alub`、`kz`，KZ=`100101` 加、`000001` 取 A、`101010` 取 B，`alub=0` 输出，否则 `ZZZZZZZZ`），其余沿用实验七和 C8JHE1。
- 实验十六用 CPLD 实现 8212 并行输出口，OUT 指令 `1111 Ri`，表 3-14 只改写 1F 为 `010207`，程序 `44 F0 08 00`。
- 实验十七是基于 RISC 的五指令处理器（MOV/ADD/JMP/LOAD/STORE，单字节与双字节格式，寄存器 R0/R1/R2/AC），监控程序把 `（10H）` 读入 R0、经 AC 自加后写回 `0AH`，再读 `11H` 跳到 `00H`，共 9 个机器周期（实验七同一任务需 34 个）。

## 版本辨认

- 《组成原理实验箱 C9JH20146》标称 115 页。公开目录中的实验一至十一与课程版起始页一致，实验十二至十七均比课程版早一页。公开预览能核对硬件概述和部分模块说明，尚缺实验八至十七的操作正文。[C9JH20146 预览](https://www.renrendoc.com/paper/160526140.html) · [CJH 同名资料](https://max.book118.com/html/2016/0608/45154676.shtm) · [17 项实验对照](experiment-map.md)
- 沈阳工业大学 2010 年版 C8JH 指导书的目录列 7 项，实验六为数据通路，实验七为微控制器。仓库内的 19 页 C8JH 版把微控制器列为实验六。对照资料时应同时核对实验名和图表号。[高校版目录](https://wenku.so.com/d/79aaca446cf112d5f18c88ed6eb02e6a)
- 淮阴师范学院的 DVCC 实验室介绍也列出带移位模型机和复杂模型机。2006 年《计算机组成原理题解与实验指导》附录列到实验十六，另有三项课程设计。两者均可查证题名，具体程序和接线仍以对应板型为准。[实验室介绍](http://cs.hytc.edu.cn/lab/info/1040/1543.htm) · [书目](https://book.douban.com/subject/2047443/)
- 另一份 41 页讲稿使用 R0–R3 和 ISP1032E，目标实验箱则采用三个工作寄存器和 EPM240，扩展片选需要独立核对。[异代讲稿](https://www.renrendoc.com/paper/264797036.html)

## 可以直接核对的电路信息

C9JH 资料第 1.4.2–1.4.6 节说明了移位器 U34（74LS299）、寄存器堆 U41–U43（74LS374）、PC 的 U38/U39（74LS161）和 U40（74LS245）、地址锁存 U37（74LS273）以及时序发生器 U45（74LS175）。标称 6264 静态 RAM 容量为 8 KB，当前实验接线模拟 A0–A7 可寻址的 256 B。课程版使用六位微地址，对应 64 个 24 位微码字。[硬件预览](https://www.renrendoc.com/paper/160526140.html)

实物板上的 8255、8253、8259、ADC0809、DAC0832、IDT7132 和 EPM240T100 可据丝印辨认。具体片选、跳线和 CPLD 工程仍缺对应版本的原始材料。芯片手册可用于查引脚、时序和工作方式。[器件资料索引](https://github.com/hellocheng37/C8JHVirtualLab/tree/main/references)

## 微码原表和实测差异

课程版表 3-6 和 C8JH 表 6.2 的 25 个字按地址 00H–18H 排列如下。

```text
00  058110 05ED82 04C048 04E004 04B005 05A206 959A01 04E00D
08  041001 05ED83 05ED87 05ED8E 05ED96 048201 04E00F 04A015
10  05ED92 05ED94 04A017 058001 042018 070A01 04D181 070A10
18  068A11
```

图 3-13 中，STA 经过 0AH、07H、0DH，最后由 R0 驱动总线并写 RAM。原表 0DH 为 `048201`，WE=0。编程器的修订版按流程图将该字改为 `068201`，仅置 WE 位。两个第三方教学示例也采用此值，厂方是否发布过勘误仍待确认。[实验七 DVC](https://github.com/HarleyEhrich/DvccSimulationEnvironment/blob/fdb082eb52c18a95015fc12058824345875cf038/resource/file_resource/presetcode/实验七：基本模型机的设计与实现.dvc) · [C8JH 教学程序](https://github.com/hellocheng37/C8JHVirtualLab/blob/main/src/core/microcode.cpp)

课程版实验七「联机读/写微程序和机器指令」把 `C8JHE1` 称作装载文件名，给出的第一个字的联机表示是 `108105`。这与第三方实验七 `$M0000108105` 的三个字节一致。原厂装载文件、联机软件 README、串口时序和出厂控存镜像尚待取得。[导入与实验验证](actionable-spec.md)
