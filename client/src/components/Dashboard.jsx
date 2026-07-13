import React, { useState, useEffect } from 'react';

const API_BASE = '/api';

function Dashboard({ onBack }) {
  const [sessions, setSessions] = useState([]);
  const [filter, setFilter] = useState('all');
  const [stats, setStats] = useState({ total: 0, avgScore: 0, totalItems: 0, totalCorrect: 0, studyCount: 0, examCount: 0 });

  useEffect(() => {
    fetchSessions();
  }, []);

  const fetchSessions = async () => {
    try {
      const res = await fetch(`${API_BASE}/sessions`);
      const data = await res.json();
      setSessions(data);
      
      const total = data.length;
      const avgScore = total > 0 ? Math.round(data.reduce((sum, s) => sum + (s.score || 0), 0) / total) : 0;
      
      const examSessions = data.filter(s => s.mode === 'exam');
      const studySessions = data.filter(s => s.mode !== 'exam');
      
      let totalItems = 0;
      let totalCorrect = 0;
      data.forEach(s => {
        if (s.mode === 'exam') {
          totalItems += s.total_questions || 0;
          totalCorrect += s.correct_count || 0;
        } else {
          totalItems += s.total_steps || 0;
          totalCorrect += s.correct_steps || 0;
        }
      });
      
      setStats({ 
        total, 
        avgScore, 
        totalItems, 
        totalCorrect,
        studyCount: studySessions.length,
        examCount: examSessions.length
      });
    } catch (err) {
      console.error('获取统计数据失败:', err);
    }
  };

  const handleDeleteSession = async (id) => {
    if (!confirm('确定删除此条培训记录？')) return;
    try {
      await fetch(`${API_BASE}/sessions/${id}`, { method: 'DELETE' });
      fetchSessions();
    } catch (err) {
      alert('删除失败: ' + err.message);
    }
  };

  const handleClearAllSessions = async () => {
    if (!confirm('确定清空所有培训记录？此操作不可恢复！')) return;
    try {
      await fetch(`${API_BASE}/sessions?confirm=true`, { method: 'DELETE' });
      fetchSessions();
    } catch (err) {
      alert('清空失败: ' + err.message);
    }
  };

  const filteredSessions = sessions.filter(s => {
    if (filter === 'all') return true;
    if (filter === 'study') return s.mode !== 'exam';
    if (filter === 'exam') return s.mode === 'exam';
    return true;
  });

  return (
    <div>
      <div className="nav-tabs">
        <div className="nav-tab" onClick={onBack}>SOP课程</div>
        <div className="nav-tab active">培训统计</div>
      </div>

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-value">{stats.total}</div>
          <div className="stat-label">培训总人次</div>
        </div>
        <div className="stat-card">
          <div className="stat-value">{stats.avgScore}分</div>
          <div className="stat-label">平均分</div>
        </div>
        <div className="stat-card">
          <div className="stat-value">{stats.examCount}</div>
          <div className="stat-label">考试次数</div>
        </div>
        <div className="stat-card">
          <div className="stat-value">
            {stats.totalItems > 0 ? Math.round((stats.totalCorrect / stats.totalItems) * 100) : 0}%
          </div>
          <div className="stat-label">总正确率</div>
        </div>
      </div>

      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
          <h3 style={{ margin: 0 }}>培训记录</h3>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <button 
              className={`btn ${filter === 'all' ? 'btn-primary' : 'btn-default'}`}
              onClick={() => setFilter('all')}
            >
              全部
            </button>
            <button 
              className={`btn ${filter === 'study' ? 'btn-primary' : 'btn-default'}`}
              onClick={() => setFilter('study')}
            >
              学习模式
            </button>
            <button 
              className={`btn ${filter === 'exam' ? 'btn-primary' : 'btn-default'}`}
              onClick={() => setFilter('exam')}
            >
              考试模式
            </button>
            {sessions.length > 0 && (
              <button
                className="btn btn-danger"
                onClick={handleClearAllSessions}
                style={{ marginLeft: '8px' }}
              >
                清空所有记录
              </button>
            )}
          </div>
        </div>
        
        {filteredSessions.length === 0 ? (
          <div className="empty-state" style={{ padding: '40px' }}>
            <p>暂无培训记录</p>
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table>
              <thead>
                <tr>
                  <th>学员</th>
                  <th>课程</th>
                  <th>模式</th>
                  <th>得分</th>
                  <th>答对/总题</th>
                  <th>正确率</th>
                  <th>时间</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {filteredSessions.map(s => {
                  const isExam = s.mode === 'exam';
                  const total = isExam ? (s.total_questions || 0) : (s.total_steps || 0);
                  const correct = isExam ? (s.correct_count || 0) : (s.correct_steps || 0);
                  
                  return (
                    <tr key={s.id}>
                      <td>{s.user_name}</td>
                      <td>{s.sop_title}</td>
                      <td>
                        <span className="tag" style={{ 
                          background: isExam ? '#fff7e6' : '#e6f7ff',
                          color: isExam ? '#fa8c16' : '#1890ff'
                        }}>
                          {isExam ? '📝 考试' : '📖 学习'}
                        </span>
                      </td>
                      <td>
                        <span style={{
                          color: s.score >= 80 ? '#52c41a' : s.score >= 60 ? '#faad14' : '#ff4d4f',
                          fontWeight: 600
                        }}>
                          {s.score}分
                        </span>
                      </td>
                      <td>{correct} / {total}</td>
                      <td>
                        {total > 0 ? Math.round((correct / total) * 100) : 0}%
                      </td>
                      <td>{new Date(s.created_at).toLocaleString()}</td>
                      <td>
                        <button
                          onClick={() => handleDeleteSession(s.id)}
                          style={{
                            padding: '2px 10px',
                            fontSize: '12px',
                            background: '#ff4d4f',
                            color: '#fff',
                            border: 'none',
                            borderRadius: '4px',
                            cursor: 'pointer'
                          }}
                        >
                          删除
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export default Dashboard;
