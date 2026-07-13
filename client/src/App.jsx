import React, { useState, useEffect } from 'react';
import SOPEditor from './components/SOPEditor';
import TrainView from './components/TrainView';
import Dashboard from './components/Dashboard';

const API_BASE = '/api';
const USE_MOCK = false;

const MOCK_SOPS = [
  {
    id: 13,
    title: "X2097 作业指导书",
    description: "文件编号: X2097",
    document_no: "X2097",
    version: "A/0",
    step_count: 11,
    question_count: 47,
    created_at: "2026-07-03 08:25:42"
  }
];

function App() {
  const [activeTab, setActiveTab] = useState('list');
  const [sops, setSops] = useState([]);
  const [selectedSop, setSelectedSop] = useState(null);
  const [editingSop, setEditingSop] = useState(null);
  const [loading, setLoading] = useState(false);
  const [trainMode, setTrainMode] = useState('study');

  useEffect(() => {
    fetchSops();
  }, []);

  const fetchSops = async () => {
    try {
      if (USE_MOCK) {
        setSops(MOCK_SOPS);
      } else {
        const res = await fetch(`${API_BASE}/sops`);
        const data = await res.json();
        setSops(data);
      }
    } catch (err) {
      console.error('获取SOP列表失败:', err);
    }
  };

  const handleCreateSop = async (title, description) => {
    try {
      const res = await fetch(`${API_BASE}/sops`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, description })
      });
      const data = await res.json();
      await fetchSops();
      setEditingSop(data.id);
      setActiveTab('edit');
    } catch (err) {
      alert('创建失败: ' + err.message);
    }
  };

  const handleDeleteSop = async (id) => {
    if (!confirm('确定要删除这个SOP吗？')) return;
    try {
      await fetch(`${API_BASE}/sops/${id}`, { method: 'DELETE' });
      await fetchSops();
    } catch (err) {
      alert('删除失败: ' + err.message);
    }
  };

  const handleStartTraining = (sop, mode) => {
    setSelectedSop(sop);
    setTrainMode(mode);
    setActiveTab('train');
  };

  const handleEditSop = (sop) => {
    setEditingSop(sop.id);
    setActiveTab('edit');
  };

  const handleSeedData = async () => {
    try {
      setLoading(true);
      await fetch(`${API_BASE}/seed`, { method: 'POST' });
      await fetchSops();
      alert('演示数据已创建！');
    } catch (err) {
      alert('创建演示数据失败: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleImportSOP = async () => {
    try {
      setLoading(true);
      const filePath = '../WI-ENG-0322 X2097  PACK 自动线作业指导书20250312.xlsx';
      const res = await fetch(`${API_BASE}/import-sop`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filePath })
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || '导入失败');
      }
      const data = await res.json();
      await fetchSops();
      alert(`SOP导入成功！\n步骤数：${data.stepCount}\n题目数：${data.questionCount}`);
    } catch (err) {
      alert('导入失败: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <header style={{ background: '#fff', borderBottom: '1px solid #e8e8e8', padding: '16px 0' }}>
        <div className="container" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h1 style={{ fontSize: '20px', color: '#1677ff' }}>智训工场 — 交互式 SOP 培训平台</h1>
          <div style={{ display: 'flex', gap: '8px' }}>
            {activeTab !== 'list' && (
              <button className="btn btn-default" onClick={() => setActiveTab('list')}>
                ← 返回列表
              </button>
            )}
            <button className="btn btn-primary" onClick={() => { setEditingSop(null); setActiveTab('create'); }}>
              + 新建SOP
            </button>
            <button className="btn btn-default" onClick={handleImportSOP} disabled={loading}>
              {loading ? '导入中...' : '📄 导入X2097 SOP'}
            </button>
            <button className="btn btn-default" onClick={handleSeedData} disabled={loading}>
              {loading ? '创建中...' : '📦 演示数据'}
            </button>
          </div>
        </div>
      </header>

      <div className="container">
        {activeTab === 'list' && (
          <div>
            <div className="nav-tabs">
              <div className={`nav-tab ${activeTab === 'list' ? 'active' : ''}`} onClick={() => setActiveTab('list')}>
                SOP课程
              </div>
              <div className="nav-tab" onClick={() => setActiveTab('dashboard')}>
                培训统计
              </div>
            </div>

            {sops.length === 0 ? (
              <div className="empty-state">
                <h3>暂无SOP课程</h3>
                <p>点击右上角「新建SOP」开始创建，或点击「导入X2097 SOP」快速导入真实产线SOP</p>
              </div>
            ) : (
              <div className="sop-list">
                {sops.map(sop => (
                  <div key={sop.id} className="sop-card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                      <h3 style={{ marginBottom: '8px' }}>{sop.title}</h3>
                      {sop.document_no && (
                        <span className="tag tag-default">{sop.document_no}</span>
                      )}
                    </div>
                    <p style={{ marginBottom: '8px' }}>{sop.description || '暂无描述'}</p>
                    <div className="meta" style={{ marginBottom: '12px' }}>
                      <span>📚 {sop.step_count || 0} 个步骤</span>
                      <span style={{ marginLeft: '12px' }}>📝 {sop.question_count || 0} 道考题</span>
                    </div>
                    <div className="meta" style={{ marginBottom: '12px' }}>
                      <span>创建于 {new Date(sop.created_at).toLocaleDateString()}</span>
                      {sop.version && <span style={{ marginLeft: '12px' }}>版本: {sop.version}</span>}
                    </div>
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                      <button className="btn btn-success" onClick={() => handleStartTraining(sop, 'study')}>
                        📖 学习模式
                      </button>
                      <button className="btn btn-warning" onClick={() => handleStartTraining(sop, 'exam')}>
                        📝 开始考试
                      </button>
                      <button className="btn btn-default" onClick={() => handleEditSop(sop)}>
                        编辑
                      </button>
                      <button className="btn btn-danger" onClick={() => handleDeleteSop(sop.id)}>
                        删除
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'dashboard' && <Dashboard onBack={() => setActiveTab('list')} />}

        {(activeTab === 'create' || activeTab === 'edit') && (
          <SOPEditor
            sopId={editingSop}
            onSave={() => { fetchSops(); setActiveTab('list'); }}
            onCancel={() => setActiveTab('list')}
          />
        )}

        {activeTab === 'train' && selectedSop && (
          <TrainView
            sop={selectedSop}
            mode={trainMode}
            onComplete={() => { fetchSops(); setActiveTab('list'); }}
            onExit={() => setActiveTab('list')}
          />
        )}
      </div>
    </div>
  );
}

export default App;
