const MOCK_SOP = {
  id: 13,
  title: "X2097 作业指导书",
  description: "文件编号: X2097",
  document_no: "X2097",
  version: "A/0",
  step_count: 11,
  question_count: 47,
  steps: [
    {
      id: 171,
      sop_id: 13,
      order_index: 0,
      title: "焊接上料",
      description: "1.取上一工站装满PACK的托盘并检查其是否合格，确认合格后继续作业；\n2.如图1将装有合格产品的托盘放入上料传输带上；\n3.如图3上料相机扫描电芯上的正极弹片定位；\n4.如图4机械手将托盘上的电池放置在治具内，需放置到位；\n5.PACK二维码：H9M 1 37 1 0000 0GMW C X",
      standard_content: "1.取上一工站装满PACK的托盘并检查其是否合格，确认合格后继续作业；\n2.如图1将装有合格产品的托盘放入上料传输带上；\n3.如图3上料相机扫描电芯上的正极弹片定位；\n4.如图4机械手将托盘上的电池放置在治具内，需放置到位；\n5.PACK二维码：H9M 1 37 1 0000 0GMW C X",
      warnings: ["员工作业前必须佩戴好相关的防护品"],
      device_params: [],
      image_url: "/sop-docs/sheets/sheet5.png",
      images: [],
      pdf_page: 2,
      pdf_url: "/sop-docs/WI-ENG-0322 X2097  PACK 自动线作业指导书20250312.pdf",
      has_hotspot: 0,
      station_no: "OP01",
      hotspots: []
    },
    {
      id: 172,
      sop_id: 13,
      order_index: 1,
      title: "焊接下料",
      description: "1.使用机械手将合格品放置在托盘内，需放置到位，弹片极耳不可与托盘发生碰撞；\n2.从下料口取出装有合格品的托盘,确认合格后进入下一工站；\n3.主画面中先点击“工站选择”，接着选择“OCV测试工站”",
      standard_content: "1.使用机械手将合格品放置在托盘内，需放置到位，弹片极耳不可与托盘发生碰撞；\n2.从下料口取出装有合格品的托盘,确认合格后进入下一工站；\n3.主画面中先点击“工站选择”，接着选择“OCV测试工站”",
      warnings: ["员工作业前必须佩戴好相关的防护品"],
      device_params: [],
      image_url: "/sop-docs/sheets/sheet6.png",
      images: [],
      pdf_page: 3,
      pdf_url: "/sop-docs/WI-ENG-0322 X2097  PACK 自动线作业指导书20250312.pdf",
      has_hotspot: 0,
      station_no: "OP02",
      hotspots: []
    },
    {
      id: 173,
      sop_id: 13,
      order_index: 2,
      title: "平面度检测",
      description: "1.取上工站完成品一套并检查其是否完好，确认合格后继续作业；\n2.抓取PACK左右两侧，从托盘中取出PACK；\n3.正负极弹片无损坏、变形，镀金层无刮伤；",
      standard_content: "1.取上工站完成品一套并检查其是否完好，确认合格后继续作业；\n2.抓取PACK左右两侧，从托盘中取出PACK；\n3.正负极弹片无损坏、变形，镀金层无刮伤；",
      warnings: ["员工作业前必须佩戴好相关的防护品"],
      device_params: [],
      image_url: "/sop-docs/sheets/sheet8.png",
      images: [],
      pdf_page: 4,
      pdf_url: "/sop-docs/WI-ENG-0322 X2097  PACK 自动线作业指导书20250312.pdf",
      has_hotspot: 0,
      station_no: "OP03",
      hotspots: []
    },
    {
      id: 174,
      sop_id: 13,
      order_index: 3,
      title: "附件盒安装",
      description: "1.取上工站完成品一套并检查其是否完好，确认合格后继续作业；\n2.抓取PACK左右两侧，从托盘中取出PACK；\n3.安装附件盒，确认安装到位；",
      standard_content: "1.取上工站完成品一套并检查其是否完好，确认合格后继续作业；\n2.抓取PACK左右两侧，从托盘中取出PACK；\n3.安装附件盒，确认安装到位；",
      warnings: ["员工作业前必须佩戴好相关的防护品"],
      device_params: [],
      image_url: "/sop-docs/sheets/sheet9.png",
      images: [],
      pdf_page: 5,
      pdf_url: "/sop-docs/WI-ENG-0322 X2097  PACK 自动线作业指导书20250312.pdf",
      has_hotspot: 0,
      station_no: "OP03",
      hotspots: []
    },
    {
      id: 175,
      sop_id: 13,
      order_index: 4,
      title: "VOC测试",
      description: "1.取上工站完成品一套并检查其是否完好，确认合格后继续作业；\n2.将PACK放置在测试治具内；\n3.设备自动进行VOC测试；\n4.测试结果OK则流入下一工站；",
      standard_content: "1.取上工站完成品一套并检查其是否完好，确认合格后继续作业；\n2.将PACK放置在测试治具内；\n3.设备自动进行VOC测试；\n4.测试结果OK则流入下一工站；",
      warnings: ["员工作业前必须佩戴好相关的防护品"],
      device_params: [],
      image_url: "/sop-docs/sheets/sheet10.png",
      images: [],
      pdf_page: 6,
      pdf_url: "/sop-docs/WI-ENG-0322 X2097  PACK 自动线作业指导书20250312.pdf",
      has_hotspot: 0,
      station_no: "OP03",
      hotspots: []
    },
    {
      id: 176,
      sop_id: 13,
      order_index: 5,
      title: "贴胶上料",
      description: "1.取上一工站装满PACK的托盘并检查其是否合格，确认合格后继续作业；\n2.将装有合格产品的托盘放入上料传输带上；\n3.上料相机扫描电芯上的正极弹片定位；",
      standard_content: "1.取上一工站装满PACK的托盘并检查其是否合格，确认合格后继续作业；\n2.将装有合格产品的托盘放入上料传输带上；\n3.上料相机扫描电芯上的正极弹片定位；",
      warnings: ["员工作业前必须佩戴好相关的防护品"],
      device_params: [],
      image_url: "/sop-docs/sheets/sheet14.png",
      images: [],
      pdf_page: 7,
      pdf_url: "/sop-docs/WI-ENG-0322 X2097  PACK 自动线作业指导书20250312.pdf",
      has_hotspot: 0,
      station_no: "OP04",
      hotspots: []
    },
    {
      id: 177,
      sop_id: 13,
      order_index: 6,
      title: "贴胶下料",
      description: "1.使用机械手将合格品放置在托盘内，需放置到位，弹片极耳不可与托盘发生碰撞；\n2.从下料口取出装有合格品的托盘,确认合格后进入下一工站；",
      standard_content: "1.使用机械手将合格品放置在托盘内，需放置到位，弹片极耳不可与托盘发生碰撞；\n2.从下料口取出装有合格品的托盘,确认合格后进入下一工站；",
      warnings: ["员工作业前必须佩戴好相关的防护品"],
      device_params: [],
      image_url: "/sop-docs/sheets/sheet15.png",
      images: [],
      pdf_page: 8,
      pdf_url: "/sop-docs/WI-ENG-0322 X2097  PACK 自动线作业指导书20250312.pdf",
      has_hotspot: 0,
      station_no: "OP05",
      hotspots: []
    },
    {
      id: 178,
      sop_id: 13,
      order_index: 7,
      title: "成品外观检查",
      description: "1.取上工站完成品一套并检查其是否完好，确认合格后继续作业；\n2.抓取PACK左右两侧，从托盘中取出PACK，目检PACK贴胶；\n3.正负极弹片无损坏、变形，镀金层无刮伤；",
      standard_content: "1.取上工站完成品一套并检查其是否完好，确认合格后继续作业；\n2.抓取PACK左右两侧，从托盘中取出PACK，目检PACK贴胶；\n3.正负极弹片无损坏、变形，镀金层无刮伤；",
      warnings: ["员工作业前必须佩戴好相关的防护品"],
      device_params: [],
      image_url: "/sop-docs/sheets/sheet17.png",
      images: [],
      pdf_page: 9,
      pdf_url: "/sop-docs/WI-ENG-0322 X2097  PACK 自动线作业指导书20250312.pdf",
      has_hotspot: 0,
      station_no: "OP06",
      hotspots: []
    },
    {
      id: 179,
      sop_id: 13,
      order_index: 8,
      title: "成品外观检查",
      description: "1.取上工站完成品一套并检查其是否完好，确认合格后继续作业；\n2.抓取PACK左右两侧，从托盘中取出PACK，目检PACK贴胶；\n3.正负极弹片无损坏、变形，镀金层无刮伤；",
      standard_content: "1.取上工站完成品一套并检查其是否完好，确认合格后继续作业；\n2.抓取PACK左右两侧，从托盘中取出PACK，目检PACK贴胶；\n3.正负极弹片无损坏、变形，镀金层无刮伤；",
      warnings: ["员工作业前必须佩戴好相关的防护品"],
      device_params: [],
      image_url: "/sop-docs/sheets/sheet18.png",
      images: [],
      pdf_page: 10,
      pdf_url: "/sop-docs/WI-ENG-0322 X2097  PACK 自动线作业指导书20250312.pdf",
      has_hotspot: 0,
      station_no: "OP06",
      hotspots: []
    },
    {
      id: 180,
      sop_id: 13,
      order_index: 9,
      title: "扫描PACK二维码",
      description: "1.取上工站完成品一套并检查其是否完好，确认合格后继续作业；\n2.将装满合格品PACK的吸塑盘放置在设备的移动盘上；\n3.设备自动开始测试；\n4.显示OK为合格品，待包装入库；",
      standard_content: "1.取上工站完成品一套并检查其是否完好，确认合格后继续作业；\n2.将装满合格品PACK的吸塑盘放置在设备的移动盘上；\n3.设备自动开始测试；\n4.显示OK为合格品，待包装入库；",
      warnings: ["员工作业前必须佩戴好相关的防护品"],
      device_params: [],
      image_url: "/sop-docs/sheets/sheet19.png",
      images: [],
      pdf_page: 11,
      pdf_url: "/sop-docs/WI-ENG-0322 X2097  PACK 自动线作业指导书20250312.pdf",
      has_hotspot: 0,
      station_no: "OP07",
      hotspots: []
    },
    {
      id: 181,
      sop_id: 13,
      order_index: 10,
      title: "包装",
      description: "1.按下图进行组装刀卡，再按照下图流程进行组装；\n2.检查产品包装有无问题，确认合格后入库；",
      standard_content: "1.按下图进行组装刀卡，再按照下图流程进行组装；\n2.检查产品包装有无问题，确认合格后入库；",
      warnings: ["员工作业前必须佩戴好相关的防护品"],
      device_params: [],
      image_url: "/sop-docs/sheets/sheet20.png",
      images: [],
      pdf_page: 12,
      pdf_url: "/sop-docs/WI-ENG-0322 X2097  PACK 自动线作业指导书20250312.pdf",
      has_hotspot: 0,
      station_no: "OP08",
      hotspots: []
    }
  ]
};

const MOCK_EXAM_SETTINGS = {
  question_count: 10,
  pass_score: 80
};

const MOCK_QUESTIONS = [
  {
    id: 1,
    sop_id: 13,
    type: "single",
    question: "PACK二维码编码中，0GMW代表什么？",
    options: ["供应商代码", "工程代码（X2097）", "年份", "版本号"],
    answer: "B",
    step_id: 171,
    difficulty: 2,
    explanation: "0GMW代表X2097工程代码"
  },
  {
    id: 2,
    sop_id: 13,
    type: "judge",
    question: "上料传输带上托盘可以叠加放置吗？",
    answer: "false",
    step_id: 171,
    difficulty: 1,
    explanation: "上料传输带上托盘不可叠加"
  },
  {
    id: 3,
    sop_id: 13,
    type: "match",
    question: "请将设备参数与对应工站匹配",
    interactive_data: {
      leftItems: ["OCV 3.73V-3.78V", "内阻 250mΩ-380mΩ", "探针寿命 10万次"],
      rightItems: ["OCV测试工站", "贴胶下料工站", "贴胶下料工站"]
    },
    answer: "0-0,1-1,2-2",
    step_id: 177,
    difficulty: 2,
    explanation: "OCV电压参数对应OCV测试工站，内阻和探针寿命对应贴胶下料工站"
  },
  {
    id: 4,
    sop_id: 13,
    type: "scenario",
    question: "当探针使用次数超过寿命设置时，应该怎么做？",
    options: ["继续使用直到完全损坏", "及时更换探针并清除计数", "只清除计数不更换", "通知品质人员"],
    interactive_data: {
      consequences: {
        "A": "❌ 继续使用会导致测试不准确，产生不良品",
        "B": "✅ 正确！及时更换探针并清除计数，确保测试精度",
        "C": "❌ 只清除计数不更换，探针已磨损，测试仍不准确",
        "D": "❌ 通知品质人员不能解决探针磨损问题"
      }
    },
    answer: "B",
    step_id: 177,
    difficulty: 2,
    explanation: "探针到达使用寿命时需及时更换并清除计数"
  },
  {
    id: 5,
    sop_id: 13,
    type: "sort",
    question: "请按正确顺序排列焊接上料的操作步骤",
    options: ["放置托盘到传输带", "检查托盘是否合格", "机械手放置电池到治具", "相机扫描正极弹片"],
    answer: "1,0,3,2",
    step_id: 171,
    difficulty: 2,
    explanation: "先检查再上料，扫描定位后放置"
  },
  {
    id: 6,
    sop_id: 13,
    type: "single",
    question: "每盘可以摆放多少PCS产品？",
    options: ["50 PCS", "80 PCS", "100 PCS", "120 PCS"],
    answer: "C",
    step_id: 178,
    difficulty: 1,
    explanation: "产品负极朝上，极耳对齐吸塑盘开槽口，每盘可摆放100 PCS"
  },
  {
    id: 7,
    sop_id: 13,
    type: "judge",
    question: "作业过程中可以直接用手接触电池表面吗？",
    answer: "false",
    step_id: 178,
    difficulty: 1,
    explanation: "全程作业中需佩戴手指套，不可与电芯表面直接接触"
  },
  {
    id: 8,
    sop_id: 13,
    type: "single",
    question: "一箱共计装多少PCS产品？",
    options: ["1000 PCS", "1500 PCS", "2000 PCS", "2500 PCS"],
    answer: "C",
    step_id: 181,
    difficulty: 1,
    explanation: "一盘装100Pcs产品，一箱装21Pcs盘，共计2000Pcs"
  },
  {
    id: 9,
    sop_id: 13,
    type: "scenario",
    question: "扫码测试显示NG时，应该怎么做？",
    options: ["直接流入下一工站", "挑选出来贴上不良标签", "重新扫码直到显示OK", "丢弃不良品"],
    interactive_data: {
      consequences: {
        "A": "❌ 不良品流入下一工站会造成品质问题",
        "B": "✅ 正确！NG为不良品，需挑选出来贴上不良标签",
        "C": "❌ 重新扫码不能解决产品本身的不良问题",
        "D": "❌ 不良品不能直接丢弃，需要记录和追溯"
      }
    },
    answer: "B",
    step_id: 180,
    difficulty: 2,
    explanation: "NG为不良品，需挑选出来，贴上不良标签"
  },
  {
    id: 10,
    sop_id: 13,
    type: "sort",
    question: "请按正确顺序排列成品外观检查的操作步骤",
    options: ["检测黑色密封圈", "检查弹片是否损坏", "取出PACK", "放入吸塑盘"],
    answer: "2,1,0,3",
    step_id: 178,
    difficulty: 2,
    explanation: "先取出再检查，最后放入吸塑盘"
  }
];

export const mockApi = {
  getSopDetail: () => Promise.resolve(MOCK_SOP),
  getExamSettings: () => Promise.resolve(MOCK_EXAM_SETTINGS),
  getExamQuestions: (count = 10) => {
    const shuffled = [...MOCK_QUESTIONS].sort(() => Math.random() - 0.5);
    return Promise.resolve(shuffled.slice(0, count));
  },
  createSession: () => Promise.resolve({ id: 'demo-session-' + Date.now() }),
  saveResponse: () => Promise.resolve(),
  updateSession: () => Promise.resolve(),
  getSessions: () => Promise.resolve([])
};

export default mockApi;
