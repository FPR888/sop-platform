import React, { useState, useEffect } from 'react';

const API_BASE = '/api';

function SOPEditor({ sopId, onSave, onCancel }) {
  const [sop, setSop] = useState({ title: '', description: '', document_no: '', version: '' });
  const [steps, setSteps] = useState([]);
  const [questions, setQuestions] = useState([]);
  const [examSettings, setExamSettings] = useState({ question_count: 5, pass_score: 60 });
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState('steps');

  const [showStepModal, setShowStepModal] = useState(false);
  const [editingStep, setEditingStep] = useState(null);
  const [stepForm, setStepForm] = useState({ title: '', description: '', image_url: '', has_hotspot: false, station_no: '' });

  const [showHotspotModal, setShowHotspotModal] = useState(false);
  const [hotspotStep, setHotspotStep] = useState(null);
  const [hotspots, setHotspots] = useState([]);

  const [showQuestionModal, setShowQuestionModal] = useState(false);
  const [editingQuestion, setEditingQuestion] = useState(null);
  const [questionForm, setQuestionForm] = useState({
    type: 'single',
    question: '',
    options: ['', '', '', ''],
    answer: '',
    explanation: '',
    difficulty: 1,
    interactive_data: {}
  });

  useEffect(() => {
    if (sopId) {
      fetchSopDetail();
      fetchQuestions();
      fetchExamSettings();
    }
  }, [sopId]);

  const fetchSopDetail = async () => {
    try {
      const res = await fetch(`${API_BASE}/sops/${sopId}`);
      const data = await res.json();
      setSop({ title: data.title, description: data.description || '', document_no: data.document_no || '', version: data.version || '' });
      setSteps(data.steps || []);
    } catch (err) {
      alert('获取SOP详情失败');
    }
  };

  const fetchQuestions = async () => {
    try {
      const res = await fetch(`${API_BASE}/sops/${sopId}/questions`);
      const data = await res.json();
      setQuestions(data);
    } catch (err) {
      console.error('获取题库失败:', err);
    }
  };

  const fetchExamSettings = async () => {
    try {
      const res = await fetch(`${API_BASE}/sops/${sopId}/exam-settings`);
      const data = await res.json();
      setExamSettings(data);
    } catch (err) {
      console.error('获取考试设置失败:', err);
    }
  };

  const handleSaveSop = async () => {
    if (!sop.title.trim()) {
      alert('请输入SOP标题');
      return;
    }
    try {
      if (sopId) {
        await fetch(`${API_BASE}/sops/${sopId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(sop)
        });
        onSave();
      } else {
        const res = await fetch(`${API_BASE}/sops`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(sop)
        });
        const data = await res.json();
        window.location.reload();
      }
    } catch (err) {
      alert('保存失败: ' + err.message);
    }
  };

  const handleAddStep = () => {
    setEditingStep(null);
    setStepForm({ title: '', description: '', image_url: '', has_hotspot: false, station_no: '' });
    setShowStepModal(true);
  };

  const handleEditStep = (step) => {
    setEditingStep(step);
    setStepForm({
      title: step.title,
      description: step.description || '',
      image_url: step.image_url || '',
      has_hotspot: !!step.has_hotspot,
      station_no: step.station_no || ''
    });
    setShowStepModal(true);
  };

  const handleSaveStep = async () => {
    if (!stepForm.title.trim()) {
      alert('请输入步骤标题');
      return;
    }
    try {
      if (editingStep) {
        await fetch(`${API_BASE}/steps/${editingStep.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(stepForm)
        });
      } else {
        await fetch(`${API_BASE}/sops/${sopId}/steps`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...stepForm, order_index: steps.length })
        });
      }
      setShowStepModal(false);
      fetchSopDetail();
    } catch (err) {
      alert('保存步骤失败: ' + err.message);
    }
  };

  const handleDeleteStep = async (stepId) => {
    if (!confirm('确定删除此步骤？')) return;
    try {
      await fetch(`${API_BASE}/steps/${stepId}`, { method: 'DELETE' });
      fetchSopDetail();
    } catch (err) {
      alert('删除失败');
    }
  };

  const handleManageHotspots = (step) => {
    setHotspotStep(step);
    setHotspots(step.hotspots || []);
    setShowHotspotModal(true);
  };

  const handleImageClick = async (e) => {
    if (!hotspotStep || !hotspotStep.has_hotspot) return;
    const rect = e.target.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    
    try {
      const res = await fetch(`${API_BASE}/steps/${hotspotStep.id}/hotspots`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ x, y, radius: 30, hint: '请点击正确区域' })
      });
      if (res.ok) {
        fetchSopDetail();
        const updated = await fetch(`${API_BASE}/sops/${sopId}`).then(r => r.json());
        const step = updated.steps.find(s => s.id === hotspotStep.id);
        setHotspots(step?.hotspots || []);
      }
    } catch (err) {
      alert('添加热区失败');
    }
  };

  const handleDeleteHotspot = async (hotspotId) => {
    try {
      await fetch(`${API_BASE}/hotspots/${hotspotId}`, { method: 'DELETE' });
      fetchSopDetail();
      setHotspots(hotspots.filter(h => h.id !== hotspotId));
    } catch (err) {
      alert('删除热区失败');
    }
  };

  const handleAddQuestion = () => {
    setEditingQuestion(null);
    setQuestionForm({
      type: 'single',
      question: '',
      options: ['', '', '', ''],
      answer: '',
      explanation: '',
      difficulty: 1,
      interactive_data: {}
    });
    setShowQuestionModal(true);
  };

  const handleEditQuestion = (q) => {
    setEditingQuestion(q);
    let parsedInteractiveData = {};
    if (q.interactive_data) {
      if (typeof q.interactive_data === 'string') {
        try { parsedInteractiveData = JSON.parse(q.interactive_data); } catch(e) { parsedInteractiveData = {}; }
      } else {
        parsedInteractiveData = q.interactive_data;
      }
    }
    setQuestionForm({
      type: q.type,
      question: q.question,
      options: [...(q.options || ['', '', '', ''])],
      answer: q.answer,
      explanation: q.explanation || '',
      difficulty: q.difficulty || 1,
      interactive_data: parsedInteractiveData
    });
    setShowQuestionModal(true);
  };

  const handleSaveQuestion = async () => {
    if (!questionForm.question.trim()) {
      alert('请输入题目内容');
      return;
    }
    if (questionForm.type !== 'sort' && !questionForm.answer.trim()) {
      alert('请选择正确答案');
      return;
    }
    try {
      const payload = {
        ...questionForm,
        interactive_data: JSON.stringify(questionForm.interactive_data)
      };
      if (editingQuestion) {
        await fetch(`${API_BASE}/questions/${editingQuestion.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
      } else {
        await fetch(`${API_BASE}/sops/${sopId}/questions`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
      }
      setShowQuestionModal(false);
      fetchQuestions();
    } catch (err) {
      alert('保存题目失败: ' + err.message);
    }
  };

  const handleDeleteQuestion = async (id) => {
    if (!confirm('确定删除此题？')) return;
    try {
      await fetch(`${API_BASE}/questions/${id}`, { method: 'DELETE' });
      fetchQuestions();
    } catch (err) {
      alert('删除失败');
    }
  };

  const handleSaveExamSettings = async () => {
    try {
      await fetch(`${API_BASE}/sops/${sopId}/exam-settings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(examSettings)
      });
      alert('考试设置已保存');
    } catch (err) {
      alert('保存失败: ' + err.message);
    }
  };

  const getTypeLabel = (type) => {
    const map = { 
      single: '📝 单选题', 
      multiple: '☑️ 多选题', 
      judge: '⚖️ 判断题', 
      sort: '🔄 排序题', 
      scenario: '🎭 情景题', 
      match: '🔗 配对题',
      fill: '✏️ 填空题',
      hotspot: '🎯 实操题(图片点击)',
      findError: '🔍 找错题',
      sequence: '📍 顺序题'
    };
    return map[type] || type;
  };

  const getDifficultyLabel = (d) => {
    const map = { 1: '简单', 2: '中等', 3: '困难' };
    return map[d] || '简单';
  };

  if (!sopId) {
    return (
      <div className="card">
        <h2 style={{ marginBottom: '20px' }}>新建SOP</h2>
        <div className="form-group">
          <label>SOP标题</label>
          <input
            value={sop.title}
            onChange={e => setSop({ ...sop, title: e.target.value })}
            placeholder="例如：设备开机安全流程"
          />
        </div>
        <div className="form-group">
          <label>描述</label>
          <textarea
            value={sop.description}
            onChange={e => setSop({ ...sop, description: e.target.value })}
            placeholder="简要描述这个SOP的用途..."
          />
        </div>
        <div style={{ display: 'flex', gap: '12px' }}>
          <button className="btn btn-primary" onClick={handleSaveSop}>创建</button>
          <button className="btn btn-default" onClick={onCancel}>取消</button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="card">
        <h2 style={{ marginBottom: '16px' }}>编辑SOP：{sop.title}</h2>
        <p style={{ color: '#666', marginBottom: '20px' }}>{sop.description}</p>
        
        <div className="nav-tabs" style={{ marginBottom: '20px' }}>
          <div className={`nav-tab ${activeTab === 'steps' ? 'active' : ''}`} onClick={() => setActiveTab('steps')}>
            📋 步骤管理 ({steps.length})
          </div>
          <div className={`nav-tab ${activeTab === 'questions' ? 'active' : ''}`} onClick={() => setActiveTab('questions')}>
            📝 题库管理 ({questions.length})
          </div>
          <div className={`nav-tab ${activeTab === 'settings' ? 'active' : ''}`} onClick={() => setActiveTab('settings')}>
            ⚙️ 考试设置
          </div>
        </div>

        {activeTab === 'steps' && (
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h3>操作步骤</h3>
              <button className="btn btn-primary" onClick={handleAddStep}>+ 添加步骤</button>
            </div>

            {steps.length === 0 ? (
              <div className="empty-state" style={{ padding: '40px' }}>
                <p>暂无步骤，点击上方按钮添加</p>
              </div>
            ) : (
              <div>
                {steps.map((step, index) => (
                  <div key={step.id} className="step-item">
                    <div className="step-header">
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <span className="step-number">{index + 1}</span>
                        <strong>{step.title}</strong>
                        {step.station_no && <span className="tag tag-default">{step.station_no}</span>}
                        {step.has_hotspot === 1 && <span className="tag tag-warning">考核点</span>}
                      </div>
                      <div style={{ display: 'flex', gap: '8px' }}>
                        <button className="btn btn-default" onClick={() => handleEditStep(step)}>编辑</button>
                        {step.has_hotspot === 1 && (
                          <button className="btn btn-default" onClick={() => handleManageHotspots(step)}>热区</button>
                        )}
                        <button className="btn btn-danger" onClick={() => handleDeleteStep(step.id)}>删除</button>
                      </div>
                    </div>
                    <p style={{ color: '#666', fontSize: '14px', marginLeft: '38px', whiteSpace: 'pre-wrap' }}>
                      {step.description}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'questions' && (
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h3>题库列表</h3>
              <button className="btn btn-primary" onClick={handleAddQuestion}>+ 添加题目</button>
            </div>

            {questions.length === 0 ? (
              <div className="empty-state" style={{ padding: '40px' }}>
                <p>暂无题目，点击上方按钮添加</p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {questions.map((q, idx) => (
                  <div key={q.id} style={{ padding: '16px', border: '1px solid #e8e8e8', borderRadius: '8px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px' }}>
                      <div>
                        <span className="tag tag-primary">{getTypeLabel(q.type)}</span>
                        <span className="tag" style={{ marginLeft: '8px', background: q.difficulty === 1 ? '#f6ffed' : q.difficulty === 2 ? '#fffbe6' : '#fff2f0', color: q.difficulty === 1 ? '#52c41a' : q.difficulty === 2 ? '#faad14' : '#ff4d4f' }}>
                          {getDifficultyLabel(q.difficulty)}
                        </span>
                      </div>
                      <div style={{ display: 'flex', gap: '8px' }}>
                        <button className="btn btn-default btn-sm" onClick={() => handleEditQuestion(q)}>编辑</button>
                        <button className="btn btn-danger btn-sm" onClick={() => handleDeleteQuestion(q.id)}>删除</button>
                      </div>
                    </div>
                    <div style={{ fontWeight: 500, marginBottom: '8px' }}>{idx + 1}. {q.question}</div>
                    {q.type === 'scenario' && q.interactive_data && (
                      <div style={{ fontSize: '13px', color: '#8c8c8c', background: '#fffbe6', padding: '6px 10px', borderRadius: '4px', marginBottom: '8px' }}>
                        🎬 情景：{typeof q.interactive_data === 'string' ? JSON.parse(q.interactive_data).scenario : q.interactive_data.scenario}
                      </div>
                    )}
                    {q.type === 'match' && q.interactive_data && (() => {
                      const id = typeof q.interactive_data === 'string' ? JSON.parse(q.interactive_data) : q.interactive_data;
                      return (
                        <div style={{ display: 'flex', gap: '16px', marginBottom: '8px' }}>
                          <div style={{ flex: 1 }}>
                            {(id.leftItems || []).map((item, i) => (
                              <div key={i} style={{ fontSize: '14px', color: '#1677ff' }}>{i + 1}. {item}</div>
                            ))}
                          </div>
                          <div style={{ flex: 1 }}>
                            {(id.rightItems || []).map((item, i) => (
                              <div key={i} style={{ fontSize: '14px', color: '#52c41a' }}>{i + 1}. {item}</div>
                            ))}
                          </div>
                        </div>
                      );
                    })()}
                    {q.type !== 'match' && q.options && q.options.length > 0 && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '14px', color: '#555' }}>
                        {q.options.map((opt, i) => (
                          <div key={i} style={{
                            color: q.type === 'sort' ? '#666' : (q.answer === String.fromCharCode(65 + i) ? '#52c41a' : '#666'),
                            fontWeight: q.type === 'sort' ? 400 : (q.answer === String.fromCharCode(65 + i) ? 600 : 400)
                          }}>
                            {q.type === 'sort' ? `${i + 1}. ${opt}` : `${String.fromCharCode(65 + i)}. ${opt}`}
                            {q.type !== 'sort' && q.answer === String.fromCharCode(65 + i) && ' ✓'}
                          </div>
                        ))}
                      </div>
                    )}
                    {q.explanation && (
                      <div style={{ marginTop: '8px', fontSize: '13px', color: '#1890ff', background: '#e6f7ff', padding: '6px 10px', borderRadius: '4px' }}>
                        💡 解析：{q.explanation}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'settings' && (
          <div style={{ maxWidth: '400px' }}>
            <h3 style={{ marginBottom: '20px' }}>考试设置</h3>
            <div className="form-group">
              <label>考试题目数量</label>
              <input
                type="number"
                min="1"
                max={questions.length || 100}
                value={examSettings.question_count}
                onChange={e => setExamSettings({ ...examSettings, question_count: parseInt(e.target.value) || 5 })}
              />
              <div style={{ fontSize: '12px', color: '#999', marginTop: '4px' }}>
                当前题库共 {questions.length} 道题，考试时将从中随机抽取
              </div>
            </div>
            <div className="form-group">
              <label>及格分数（分）</label>
              <input
                type="number"
                min="0"
                max="100"
                value={examSettings.pass_score}
                onChange={e => setExamSettings({ ...examSettings, pass_score: parseInt(e.target.value) || 60 })}
              />
            </div>
            <button className="btn btn-primary" onClick={handleSaveExamSettings}>保存设置</button>
          </div>
        )}

        <div style={{ marginTop: '24px', display: 'flex', gap: '12px' }}>
          <button className="btn btn-primary" onClick={handleSaveSop}>完成编辑</button>
          <button className="btn btn-default" onClick={onCancel}>取消</button>
        </div>
      </div>

      {/* 步骤编辑弹窗 */}
      {showStepModal && (
        <div className="modal-overlay" onClick={() => setShowStepModal(false)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3>{editingStep ? '编辑步骤' : '添加步骤'}</h3>
              <button className="close-btn" onClick={() => setShowStepModal(false)}>×</button>
            </div>
            <div className="form-group">
              <label>步骤标题</label>
              <input
                value={stepForm.title}
                onChange={e => setStepForm({ ...stepForm, title: e.target.value })}
                placeholder="例如：检查设备电源状态"
              />
            </div>
            <div className="form-group">
              <label>工站编号（可选）</label>
              <input
                value={stepForm.station_no}
                onChange={e => setStepForm({ ...stepForm, station_no: e.target.value })}
                placeholder="例如：OP01"
              />
            </div>
            <div className="form-group">
              <label>操作说明</label>
              <textarea
                value={stepForm.description}
                onChange={e => setStepForm({ ...stepForm, description: e.target.value })}
                placeholder="详细描述此步骤的操作方法..."
                rows={6}
              />
            </div>
            <div className="form-group">
              <label>配图URL（可选）</label>
              <input
                value={stepForm.image_url}
                onChange={e => setStepForm({ ...stepForm, image_url: e.target.value })}
                placeholder="https://example.com/image.png"
              />
            </div>
            <div className="form-group">
              <label>
                <input
                  type="checkbox"
                  checked={stepForm.has_hotspot}
                  onChange={e => setStepForm({ ...stepForm, has_hotspot: e.target.checked })}
                />
                {' '}此步骤包含交互考核点（学员需点击图片正确区域）
              </label>
            </div>
            <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
              <button className="btn btn-default" onClick={() => setShowStepModal(false)}>取消</button>
              <button className="btn btn-primary" onClick={handleSaveStep}>保存</button>
            </div>
          </div>
        </div>
      )}

      {/* 热区管理弹窗 */}
      {showHotspotModal && hotspotStep && (
        <div className="modal-overlay" onClick={() => setShowHotspotModal(false)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3>设置考核热区 - {hotspotStep.title}</h3>
              <button className="close-btn" onClick={() => setShowHotspotModal(false)}>×</button>
            </div>
            <p style={{ marginBottom: '12px', fontSize: '14px', color: '#666' }}>
              点击下方图片区域添加正确点击位置（热区）。学员培训时需点击这些区域才算正确。
            </p>
            <div
              className="hotspot-canvas"
              style={{ border: '2px dashed #1677ff', borderRadius: '8px', overflow: 'hidden' }}
              onClick={handleImageClick}
            >
              <div style={{ position: 'relative', width: '100%', paddingBottom: '60%', background: '#f5f5f5' }}>
                {hotspotStep.image_url ? (
                  <img
                    src={hotspotStep.image_url}
                    style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', objectFit: 'contain' }}
                    alt="步骤图示"
                  />
                ) : (
                  <div style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#999' }}>
                    <div>
                      <div style={{ fontSize: '48px', marginBottom: '8px' }}>🖱️</div>
                      <div>点击此处添加热区</div>
                      <div style={{ fontSize: '12px', marginTop: '4px' }}>（建议在下方配置真实图片）</div>
                    </div>
                  </div>
                )}
                {hotspots.map(h => (
                  <div
                    key={h.id}
                    style={{
                      position: 'absolute',
                      left: `${h.x}%`,
                      top: `${h.y}%`,
                      width: `${(h.radius / 300) * 100}%`,
                      height: `${(h.radius / 300) * 100}%`,
                      minWidth: '40px',
                      minHeight: '40px',
                      transform: 'translate(-50%, -50%)',
                      borderRadius: '50%',
                      border: '3px solid #52c41a',
                      background: 'rgba(82, 196, 26, 0.2)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer'
                    }}
                    onClick={(e) => { e.stopPropagation(); handleDeleteHotspot(h.id); }}
                    title="点击删除此热区"
                  >
                    <span style={{ color: '#52c41a', fontSize: '12px', fontWeight: 'bold' }}>✓</span>
                  </div>
                ))}
              </div>
            </div>
            <div style={{ marginTop: '12px' }}>
              <p style={{ fontSize: '14px', color: '#666' }}>
                当前热区数：<strong>{hotspots.length}</strong> {hotspots.length === 0 && '（请点击上方区域添加）'}
              </p>
              {hotspots.length > 0 && (
                <p style={{ fontSize: '12px', color: '#999', marginTop: '4px' }}>
                  点击绿色圆圈可删除该热区
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 题目编辑弹窗 */}
      {showQuestionModal && (
        <div className="modal-overlay" onClick={() => setShowQuestionModal(false)}>
          <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: '600px' }}>
            <div className="modal-header">
              <h3>{editingQuestion ? '编辑题目' : '添加题目'}</h3>
              <button className="close-btn" onClick={() => setShowQuestionModal(false)}>×</button>
            </div>
            <div className="form-group">
              <label>题目类型</label>
              <select
                value={questionForm.type}
                onChange={e => {
                  const type = e.target.value;
                  let newForm = { ...questionForm, type, answer: '', interactive_data: {}, options: [] };
                  if (type === 'judge') {
                    newForm.options = ['正确', '错误'];
                    newForm.answer = 'A';
                  } else if (type === 'sort') {
                    newForm.options = ['', '', ''];
                    newForm.answer = '0,1,2';
                  } else if (type === 'scenario') {
                    newForm.options = ['', '', '', ''];
                    newForm.interactive_data = { scenario: '', consequences: {} };
                  } else if (type === 'match') {
                    newForm.options = [];
                    newForm.interactive_data = { leftItems: ['', ''], rightItems: ['', ''] };
                    newForm.answer = '0-0,1-1';
                  } else if (type === 'multiple') {
                    newForm.options = ['', '', '', ''];
                    newForm.answer = 'A,C';
                  } else if (type === 'fill') {
                    newForm.options = [];
                    newForm.interactive_data = { blanks: [{ answer: '', hint: '' }] };
                  } else if (type === 'hotspot') {
                    newForm.options = [];
                    newForm.interactive_data = { image_url: '', hotspots: [{ x: 50, y: 50, radius: 8, hint: '' }], tolerance: 8 };
                  } else if (type === 'findError') {
                    newForm.options = [];
                    newForm.interactive_data = { image_url: '', errorSpots: [{ x: 50, y: 50, radius: 8, description: '' }] };
                  } else if (type === 'sequence') {
                    newForm.options = [];
                    newForm.interactive_data = { image_url: '', points: [{ x: 25, y: 50, label: '1' }, { x: 50, y: 50, label: '2' }, { x: 75, y: 50, label: '3' }], tolerance: 10 };
                  } else {
                    newForm.options = ['', '', '', ''];
                  }
                  setQuestionForm(newForm);
                }}
              >
                <option value="single">📝 单选题</option>
                <option value="multiple">☑️ 多选题</option>
                <option value="judge">⚖️ 判断题</option>
                <option value="fill">✏️ 填空题</option>
                <option value="sort">🔄 排序题</option>
                <option value="scenario">🎭 情景题</option>
                <option value="match">🔗 配对题</option>
                <option value="hotspot">🎯 实操题(图片点击)</option>
                <option value="findError">🔍 找错题</option>
                <option value="sequence">📍 顺序题</option>
              </select>
            </div>
            <div className="form-group">
              <label>题目内容</label>
              <textarea
                value={questionForm.question}
                onChange={e => setQuestionForm({ ...questionForm, question: e.target.value })}
                placeholder="请输入题目内容..."
                rows={3}
              />
            </div>

            {/* 排序题编辑 */}
            {questionForm.type === 'sort' && (
              <div className="form-group">
                <label>排序选项（按正确顺序排列，考试时将打乱顺序让学员排序）</label>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {questionForm.options.map((opt, i) => (
                    <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ cursor: 'grab', color: '#999', fontSize: '16px' }}>☰</span>
                      <span style={{ width: '24px', color: '#1677ff', fontWeight: 600, textAlign: 'center' }}>{i + 1}</span>
                      <input
                        style={{ flex: 1 }}
                        value={opt}
                        onChange={e => {
                          const newOpts = [...questionForm.options];
                          newOpts[i] = e.target.value;
                          const newAnswer = newOpts.map((_, idx) => idx).join(',');
                          setQuestionForm({ ...questionForm, options: newOpts, answer: newAnswer });
                        }}
                        placeholder={`步骤 ${i + 1}`}
                      />
                      {questionForm.options.length > 2 && (
                        <button
                          style={{ padding: '2px 8px', background: '#ff4d4f', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '12px' }}
                          onClick={() => {
                            const newOpts = questionForm.options.filter((_, idx) => idx !== i);
                            const newAnswer = newOpts.map((_, idx) => idx).join(',');
                            setQuestionForm({ ...questionForm, options: newOpts, answer: newAnswer });
                          }}
                        >删除</button>
                      )}
                    </div>
                  ))}
                </div>
                <button
                  className="btn btn-default"
                  style={{ marginTop: '8px', fontSize: '13px' }}
                  onClick={() => {
                    const newOpts = [...questionForm.options, ''];
                    const newAnswer = newOpts.map((_, idx) => idx).join(',');
                    setQuestionForm({ ...questionForm, options: newOpts, answer: newAnswer });
                  }}
                >+ 添加选项</button>
                <div style={{ fontSize: '12px', color: '#999', marginTop: '6px' }}>
                  请按正确顺序排列选项，考试时将打乱顺序让学员排序
                </div>
              </div>
            )}

            {/* 情景判断题编辑 */}
            {questionForm.type === 'scenario' && (
              <>
                <div className="form-group">
                  <label>情景描述</label>
                  <textarea
                    value={questionForm.interactive_data?.scenario || ''}
                    onChange={e => setQuestionForm({
                      ...questionForm,
                      interactive_data: { ...questionForm.interactive_data, scenario: e.target.value }
                    })}
                    placeholder="请描述情景背景..."
                    rows={4}
                  />
                </div>
                <div className="form-group">
                  <label>选项及后果反馈</label>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {questionForm.options.map((opt, i) => (
                      <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: '4px', padding: '8px', background: '#fafafa', borderRadius: '6px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <label style={{
                            width: '28px', height: '28px', borderRadius: '50%',
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            background: questionForm.answer === String.fromCharCode(65 + i) ? '#1677ff' : '#f0f0f0',
                            color: questionForm.answer === String.fromCharCode(65 + i) ? '#fff' : '#333',
                            cursor: 'pointer', fontWeight: 600
                          }}
                          onClick={() => setQuestionForm({ ...questionForm, answer: String.fromCharCode(65 + i) })}
                          >
                            {String.fromCharCode(65 + i)}
                          </label>
                          <input
                            style={{ flex: 1 }}
                            value={opt}
                            onChange={e => {
                              const newOpts = [...questionForm.options];
                              newOpts[i] = e.target.value;
                              setQuestionForm({ ...questionForm, options: newOpts });
                            }}
                            placeholder={`选项 ${String.fromCharCode(65 + i)}`}
                          />
                        </div>
                        <input
                          style={{ marginLeft: '36px', fontSize: '13px' }}
                          value={questionForm.interactive_data?.consequences?.[String.fromCharCode(65 + i)] || ''}
                          onChange={e => {
                            const key = String.fromCharCode(65 + i);
                            setQuestionForm({
                              ...questionForm,
                              interactive_data: {
                                ...questionForm.interactive_data,
                                consequences: { ...questionForm.interactive_data.consequences, [key]: e.target.value }
                              }
                            });
                          }}
                          placeholder="选择此选项的后果反馈..."
                        />
                      </div>
                    ))}
                  </div>
                  <div style={{ fontSize: '12px', color: '#999', marginTop: '6px' }}>
                    点击左侧字母设为正确答案（当前正确答案：{questionForm.answer || '未设置'}）
                  </div>
                </div>
              </>
            )}

            {/* 配对题编辑 */}
            {questionForm.type === 'match' && (
              <div className="form-group">
                <label>配对项目</label>
                <div style={{ display: 'flex', gap: '24px' }}>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 600, marginBottom: '8px', color: '#1677ff' }}>左侧项目</div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      {(questionForm.interactive_data?.leftItems || []).map((item, i) => (
                        <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <span style={{ color: '#1677ff', fontWeight: 600, width: '20px' }}>{i + 1}</span>
                          <input
                            style={{ flex: 1 }}
                            value={item}
                            onChange={e => {
                              const newLeft = [...(questionForm.interactive_data?.leftItems || [])];
                              newLeft[i] = e.target.value;
                              setQuestionForm({
                                ...questionForm,
                                interactive_data: { ...questionForm.interactive_data, leftItems: newLeft }
                              });
                            }}
                            placeholder={`左侧 ${i + 1}`}
                          />
                          {(questionForm.interactive_data?.leftItems || []).length > 2 && (
                            <button
                              style={{ padding: '2px 6px', background: '#ff4d4f', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '11px' }}
                              onClick={() => {
                                const newLeft = (questionForm.interactive_data?.leftItems || []).filter((_, idx) => idx !== i);
                                const newRight = questionForm.interactive_data?.rightItems || [];
                                const maxLen = Math.min(newLeft.length, newRight.length);
                                const newAnswer = Array.from({ length: maxLen }, (_, idx) => `${idx}-${idx}`).join(',');
                                setQuestionForm({
                                  ...questionForm,
                                  interactive_data: { ...questionForm.interactive_data, leftItems: newLeft },
                                  answer: newAnswer
                                });
                              }}
                            >✕</button>
                          )}
                        </div>
                      ))}
                    </div>
                    <button
                      className="btn btn-default"
                      style={{ marginTop: '8px', fontSize: '13px' }}
                      onClick={() => {
                        const newLeft = [...(questionForm.interactive_data?.leftItems || []), ''];
                        const newRight = questionForm.interactive_data?.rightItems || [];
                        const maxLen = Math.min(newLeft.length, newRight.length);
                        const newAnswer = Array.from({ length: maxLen }, (_, idx) => `${idx}-${idx}`).join(',');
                        setQuestionForm({
                          ...questionForm,
                          interactive_data: { ...questionForm.interactive_data, leftItems: newLeft },
                          answer: newAnswer
                        });
                      }}
                    >+ 添加</button>
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 600, marginBottom: '8px', color: '#52c41a' }}>右侧项目</div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      {(questionForm.interactive_data?.rightItems || []).map((item, i) => (
                        <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <span style={{ color: '#52c41a', fontWeight: 600, width: '20px' }}>{i + 1}</span>
                          <input
                            style={{ flex: 1 }}
                            value={item}
                            onChange={e => {
                              const newRight = [...(questionForm.interactive_data?.rightItems || [])];
                              newRight[i] = e.target.value;
                              setQuestionForm({
                                ...questionForm,
                                interactive_data: { ...questionForm.interactive_data, rightItems: newRight }
                              });
                            }}
                            placeholder={`右侧 ${i + 1}`}
                          />
                          {(questionForm.interactive_data?.rightItems || []).length > 2 && (
                            <button
                              style={{ padding: '2px 6px', background: '#ff4d4f', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '11px' }}
                              onClick={() => {
                                const newRight = (questionForm.interactive_data?.rightItems || []).filter((_, idx) => idx !== i);
                                const newLeft = questionForm.interactive_data?.leftItems || [];
                                const maxLen = Math.min(newLeft.length, newRight.length);
                                const newAnswer = Array.from({ length: maxLen }, (_, idx) => `${idx}-${idx}`).join(',');
                                setQuestionForm({
                                  ...questionForm,
                                  interactive_data: { ...questionForm.interactive_data, rightItems: newRight },
                                  answer: newAnswer
                                });
                              }}
                            >✕</button>
                          )}
                        </div>
                      ))}
                    </div>
                    <button
                      className="btn btn-default"
                      style={{ marginTop: '8px', fontSize: '13px' }}
                      onClick={() => {
                        const newRight = [...(questionForm.interactive_data?.rightItems || []), ''];
                        const newLeft = questionForm.interactive_data?.leftItems || [];
                        const maxLen = Math.min(newLeft.length, newRight.length);
                        const newAnswer = Array.from({ length: maxLen }, (_, idx) => `${idx}-${idx}`).join(',');
                        setQuestionForm({
                          ...questionForm,
                          interactive_data: { ...questionForm.interactive_data, rightItems: newRight },
                          answer: newAnswer
                        });
                      }}
                    >+ 添加</button>
                  </div>
                </div>
                <div style={{ fontSize: '12px', color: '#999', marginTop: '6px' }}>
                  左右同序号的项目自动配对，配对关系：{questionForm.answer}
                </div>
              </div>
            )}

            {/* 填空题编辑 */}
            {questionForm.type === 'fill' && (
              <div className="form-group">
                <label>填空设置（题目中使用____表示空白处）</label>
                <div style={{ fontSize: '12px', color: '#999', marginBottom: '8px' }}>
                  提示：在题目内容中使用两个或更多下划线"____"表示填空位置
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {(questionForm.interactive_data?.blanks || []).map((blank, i) => (
                    <div key={i} style={{ display: 'flex', gap: '8px', alignItems: 'center', padding: '8px', background: '#fafafa', borderRadius: '6px' }}>
                      <span style={{ width: '60px', fontWeight: 600, color: '#1677ff' }}>空{i + 1}</span>
                      <input
                        style={{ flex: 1 }}
                        value={blank.answer}
                        onChange={e => {
                          const newBlanks = [...(questionForm.interactive_data.blanks || [])];
                          newBlanks[i] = { ...newBlanks[i], answer: e.target.value };
                          setQuestionForm({
                            ...questionForm,
                            interactive_data: { ...questionForm.interactive_data, blanks: newBlanks },
                            answer: newBlanks.map(b => b.answer).join(',')
                          });
                        }}
                        placeholder="正确答案"
                      />
                      <input
                        style={{ width: '120px' }}
                        value={blank.hint}
                        onChange={e => {
                          const newBlanks = [...(questionForm.interactive_data.blanks || [])];
                          newBlanks[i] = { ...newBlanks[i], hint: e.target.value };
                          setQuestionForm({
                            ...questionForm,
                            interactive_data: { ...questionForm.interactive_data, blanks: newBlanks }
                          });
                        }}
                        placeholder="提示(可选)"
                      />
                      {(questionForm.interactive_data?.blanks || []).length > 1 && (
                        <button
                          style={{ padding: '4px 8px', background: '#ff4d4f', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer' }}
                          onClick={() => {
                            const newBlanks = (questionForm.interactive_data.blanks || []).filter((_, idx) => idx !== i);
                            setQuestionForm({
                              ...questionForm,
                              interactive_data: { ...questionForm.interactive_data, blanks: newBlanks },
                              answer: newBlanks.map(b => b.answer).join(',')
                            });
                          }}
                        >删除</button>
                      )}
                    </div>
                  ))}
                </div>
                <button
                  className="btn btn-default"
                  style={{ marginTop: '8px', fontSize: '13px' }}
                  onClick={() => {
                    const newBlanks = [...(questionForm.interactive_data.blanks || []), { answer: '', hint: '' }];
                    setQuestionForm({
                      ...questionForm,
                      interactive_data: { ...questionForm.interactive_data, blanks: newBlanks }
                    });
                  }}
                >+ 添加空</button>
              </div>
            )}

            {/* 实操题/找错题/顺序题 - 图片和点位设置 */}
            {(questionForm.type === 'hotspot' || questionForm.type === 'findError' || questionForm.type === 'sequence') && (
              <div className="form-group">
                <label>图片设置</label>
                <input
                  value={questionForm.interactive_data?.image_url || ''}
                  onChange={e => {
                    setQuestionForm({
                      ...questionForm,
                      interactive_data: { ...questionForm.interactive_data, image_url: e.target.value }
                    });
                  }}
                  placeholder="图片URL路径，例如：/sop-docs/sheets/sheet5.png"
                  style={{ marginBottom: '12px' }}
                />
                {questionForm.interactive_data?.image_url && (
                  <div style={{ position: 'relative', border: '2px dashed #d9d9d9', borderRadius: '8px', overflow: 'hidden', marginBottom: '12px' }}>
                    <img
                      src={questionForm.interactive_data.image_url}
                      alt="题目图片"
                      style={{ width: '100%', display: 'block', cursor: 'crosshair' }}
                      onClick={e => {
                        const rect = e.target.getBoundingClientRect();
                        const x = ((e.clientX - rect.left) / rect.width) * 100;
                        const y = ((e.clientY - rect.top) / rect.height) * 100;
                        let dataKey = 'hotspots';
                        if (questionForm.type === 'findError') dataKey = 'errorSpots';
                        if (questionForm.type === 'sequence') dataKey = 'points';
                        const items = [...(questionForm.interactive_data?.[dataKey] || [])];
                        if (questionForm.type === 'hotspot') {
                          items.push({ x: Math.round(x), y: Math.round(y), radius: 8, hint: '' });
                        } else if (questionForm.type === 'findError') {
                          items.push({ x: Math.round(x), y: Math.round(y), radius: 8, description: '错误点' });
                        } else if (questionForm.type === 'sequence') {
                          items.push({ x: Math.round(x), y: Math.round(y), label: String(items.length + 1) });
                        }
                        setQuestionForm({
                          ...questionForm,
                          interactive_data: { ...questionForm.interactive_data, [dataKey]: items }
                        });
                      }}
                    />
                    {(questionForm.type === 'hotspot' ? (questionForm.interactive_data?.hotspots || []) : 
                      questionForm.type === 'findError' ? (questionForm.interactive_data?.errorSpots || []) :
                      (questionForm.interactive_data?.points || [])
                    ).map((pt, i) => {
                      const color = questionForm.type === 'hotspot' ? '#52c41a' : questionForm.type === 'findError' ? '#ff4d4f' : '#722ed1';
                      return (
                        <div key={i} style={{
                          position: 'absolute',
                          left: `${pt.x}%`, top: `${pt.y}%`,
                          transform: 'translate(-50%, -50%)',
                          width: '30px', height: '30px',
                          borderRadius: '50%',
                          border: `3px solid ${color}`,
                          background: `${color}33`,
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          color: color, fontWeight: 700, fontSize: '14px',
                          cursor: 'pointer',
                        }}
                          onClick={e => {
                            e.stopPropagation();
                            let dataKey = 'hotspots';
                            if (questionForm.type === 'findError') dataKey = 'errorSpots';
                            if (questionForm.type === 'sequence') dataKey = 'points';
                            const items = [...(questionForm.interactive_data?.[dataKey] || [])].filter((_, idx) => idx !== i);
                            setQuestionForm({
                              ...questionForm,
                              interactive_data: { ...questionForm.interactive_data, [dataKey]: items }
                            });
                          }}
                          title="点击删除"
                        >
                          {questionForm.type === 'sequence' ? pt.label : (i + 1)}
                        </div>
                      );
                    })}
                  </div>
                )}
                <div style={{ fontSize: '12px', color: '#999' }}>
                  {questionForm.type === 'hotspot' && '👆 点击图片添加正确位置的热区（点击红圈可删除）'}
                  {questionForm.type === 'findError' && '👆 点击图片添加错误位置（点击红圈可删除）'}
                  {questionForm.type === 'sequence' && '👆 按顺序点击图片添加操作点（点击紫圈可删除）'}
                </div>
                {questionForm.type === 'hotspot' && (questionForm.interactive_data?.hotspots || []).map((h, i) => (
                  <div key={i} style={{ marginTop: '8px', display: 'flex', gap: '8px', alignItems: 'center' }}>
                    <span style={{ width: '60px', fontWeight: 600, color: '#52c41a' }}>热区{i + 1}</span>
                    <input
                      style={{ flex: 1 }}
                      value={h.hint}
                      onChange={e => {
                        const items = [...(questionForm.interactive_data.hotspots || [])];
                        items[i] = { ...items[i], hint: e.target.value };
                        setQuestionForm({
                          ...questionForm,
                          interactive_data: { ...questionForm.interactive_data, hotspots: items }
                        });
                      }}
                      placeholder="提示文字"
                    />
                  </div>
                ))}
                {questionForm.type === 'findError' && (questionForm.interactive_data?.errorSpots || []).map((h, i) => (
                  <div key={i} style={{ marginTop: '8px', display: 'flex', gap: '8px', alignItems: 'center' }}>
                    <span style={{ width: '60px', fontWeight: 600, color: '#ff4d4f' }}>错误{i + 1}</span>
                    <input
                      style={{ flex: 1 }}
                      value={h.description}
                      onChange={e => {
                        const items = [...(questionForm.interactive_data.errorSpots || [])];
                        items[i] = { ...items[i], description: e.target.value };
                        setQuestionForm({
                          ...questionForm,
                          interactive_data: { ...questionForm.interactive_data, errorSpots: items }
                        });
                      }}
                      placeholder="错误描述"
                    />
                  </div>
                ))}
                {questionForm.type === 'sequence' && (
                  <div style={{ fontSize: '12px', color: '#fa8c16', marginTop: '8px' }}>
                    ⚠️ 请按照正确操作顺序依次点击添加点位
                  </div>
                )}
              </div>
            )}

            {/* 多选题答案设置 */}
            {questionForm.type === 'multiple' && (
              <div className="form-group">
                <label>正确答案（多选题可选择多个正确选项）</label>
                <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                  {(questionForm.options || []).map((opt, i) => {
                    const letter = String.fromCharCode(65 + i);
                    const correct = (questionForm.answer || '').split(',').map(s => s.trim()).includes(letter);
                    return (
                      <label key={i} style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer', padding: '6px 12px', borderRadius: '6px', background: correct ? '#e6f4ff' : '#f5f5f5', border: `1px solid ${correct ? '#1677ff' : '#d9d9d9'}` }}>
                        <input
                          type="checkbox"
                          checked={correct}
                          onChange={() => {
                            const current = (questionForm.answer || '').split(',').map(s => s.trim()).filter(s => s);
                            let newAnswer;
                            if (current.includes(letter)) {
                              newAnswer = current.filter(a => a !== letter).sort().join(',');
                            } else {
                              newAnswer = [...current, letter].sort().join(',');
                            }
                            setQuestionForm({ ...questionForm, answer: newAnswer });
                          }}
                        />
                        <span style={{ fontWeight: correct ? 600 : 400, color: correct ? '#1677ff' : '#333' }}>{letter}</span>
                      </label>
                    );
                  })}
                </div>
                <div style={{ fontSize: '12px', color: '#999', marginTop: '4px' }}>
                  当前正确答案：{questionForm.answer || '未设置'}
                </div>
              </div>
            )}

            {/* 单选题/判断题 选项编辑 */}
            {(questionForm.type === 'single' || questionForm.type === 'judge') && (
              <div className="form-group">
                <label>选项设置</label>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {questionForm.options.map((opt, i) => (
                    <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <label style={{
                        width: '28px', height: '28px', borderRadius: '50%',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        background: questionForm.answer === String.fromCharCode(65 + i) ? '#1677ff' : '#f0f0f0',
                        color: questionForm.answer === String.fromCharCode(65 + i) ? '#fff' : '#333',
                        cursor: 'pointer',
                        fontWeight: 600
                      }}
                      onClick={() => setQuestionForm({ ...questionForm, answer: String.fromCharCode(65 + i) })}
                      >
                        {String.fromCharCode(65 + i)}
                      </label>
                      {questionForm.type === 'judge' ? (
                        <span style={{ flex: 1, padding: '6px 0' }}>{opt}</span>
                      ) : (
                        <input
                          style={{ flex: 1 }}
                          value={opt}
                          onChange={e => {
                            const newOpts = [...questionForm.options];
                            newOpts[i] = e.target.value;
                            setQuestionForm({ ...questionForm, options: newOpts });
                          }}
                          placeholder={`选项 ${String.fromCharCode(65 + i)}`}
                        />
                      )}
                    </div>
                  ))}
                </div>
                <div style={{ fontSize: '12px', color: '#999', marginTop: '6px' }}>
                  点击左侧字母设为正确答案（当前正确答案：{questionForm.answer || '未设置'}）
                </div>
              </div>
            )}

            <div className="form-group">
              <label>答案解析（可选）</label>
              <textarea
                value={questionForm.explanation}
                onChange={e => setQuestionForm({ ...questionForm, explanation: e.target.value })}
                placeholder="答对或答错后显示的解析..."
                rows={2}
              />
            </div>
            <div className="form-group">
              <label>难度</label>
              <select
                value={questionForm.difficulty}
                onChange={e => setQuestionForm({ ...questionForm, difficulty: parseInt(e.target.value) })}
              >
                <option value={1}>简单</option>
                <option value={2}>中等</option>
                <option value={3}>困难</option>
              </select>
            </div>
            <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
              <button className="btn btn-default" onClick={() => setShowQuestionModal(false)}>取消</button>
              <button className="btn btn-primary" onClick={handleSaveQuestion}>保存</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default SOPEditor;
