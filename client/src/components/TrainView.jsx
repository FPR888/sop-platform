import React, { useState, useEffect, useRef, useCallback } from 'react';

import { mockApi } from '../mock-api';

const API_BASE = '/api';
const USE_MOCK = false;

// PDF.js 动态加载缓存，避免静态导入导致整个组件白屏
let _pdfjsLibPromise = null;
function loadPdfjsLib() {
  if (!_pdfjsLibPromise) {
    _pdfjsLibPromise = import('pdfjs-dist').then((lib) => {
      lib.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
      return lib;
    });
  }
  return _pdfjsLibPromise;
}

// ── CSS Keyframes injected once ──
const STYLE_ID = 'trainview-animations';
function injectAnimations() {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    @keyframes tv-fadeInUp {
      from { opacity: 0; transform: translateY(24px); }
      to { opacity: 1; transform: translateY(0); }
    }
    @keyframes tv-fadeIn {
      from { opacity: 0; }
      to { opacity: 1; }
    }
    @keyframes tv-scaleIn {
      from { opacity: 0; transform: scale(0.7); }
      to { opacity: 1; transform: scale(1); }
    }
    @keyframes tv-slideLeft {
      from { opacity: 0; transform: translateX(40px); }
      to { opacity: 1; transform: translateX(0); }
    }
    @keyframes tv-slideRight {
      from { opacity: 0; transform: translateX(-40px); }
      to { opacity: 1; transform: translateX(0); }
    }
    @keyframes tv-pulse {
      0% { transform: scale(1); }
      50% { transform: scale(1.08); }
      100% { transform: scale(1); }
    }
    @keyframes tv-shake {
      0%, 100% { transform: translateX(0); }
      10%, 30%, 50%, 70%, 90% { transform: translateX(-4px); }
      20%, 40%, 60%, 80% { transform: translateX(4px); }
    }
    @keyframes tv-ripple {
      0% { transform: scale(0); opacity: 0.6; }
      100% { transform: scale(4); opacity: 0; }
    }
    @keyframes tv-countUp {
      from { opacity: 0; transform: translateY(20px); }
      to { opacity: 1; transform: translateY(0); }
    }
    @keyframes tv-dragStart {
      0% { box-shadow: 0 2px 8px rgba(0,0,0,0.12); }
      100% { box-shadow: 0 12px 32px rgba(22,119,255,0.3); }
    }
    @keyframes tv-glowGreen {
      0% { box-shadow: 0 0 0 0 rgba(82,196,26,0.5); }
      70% { box-shadow: 0 0 0 12px rgba(82,196,26,0); }
      100% { box-shadow: 0 0 0 0 rgba(82,196,26,0); }
    }
    @keyframes tv-glowRed {
      0% { box-shadow: 0 0 0 0 rgba(255,77,79,0.5); }
      70% { box-shadow: 0 0 0 12px rgba(255,77,79,0); }
      100% { box-shadow: 0 0 0 0 rgba(255,77,79,0); }
    }
    @keyframes tv-float {
      0%, 100% { transform: translateY(0); }
      50% { transform: translateY(-6px); }
    }
    @keyframes tv-iconBounce {
      0%, 100% { transform: scale(1); }
      50% { transform: scale(1.15); }
    }
    @keyframes tv-lineGrow {
      from { stroke-dashoffset: 500; }
      to { stroke-dashoffset: 0; }
    }
    @keyframes tv-spin {
      from { transform: rotate(0deg); }
      to { transform: rotate(360deg); }
    }
    @keyframes tv-stepPulse {
      0% { opacity: 0.4; transform: scale(0.95); }
      50% { opacity: 1; transform: scale(1); }
      100% { opacity: 0.4; transform: scale(0.95); }
    }
    @keyframes tv-hotspotPulse {
      0% { transform: translate(-50%, -50%) scale(0.5); opacity: 1; }
      100% { transform: translate(-50%, -50%) scale(2); opacity: 0; }
    }
    .tv-drag-over { border-color: #1677ff !important; background: #e6f4ff !important; }
    .tv-dragging { opacity: 0.5; }
    .tv-shake-anim { animation: tv-shake 0.5s ease-in-out; }
    .tv-glow-green { animation: tv-glowGreen 0.8s ease-out; }
    .tv-glow-red { animation: tv-glowRed 0.8s ease-out; }
    .tv-pulse-anim { animation: tv-pulse 0.6s ease-in-out; }
  `;
  document.head.appendChild(style);
}

// ── Utility ──
function shuffleArray(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function parseAnswer(answer) {
  if (answer == null) return '';
  return String(answer);
}

function getDifficultyInfo(d) {
  if (d === 1) return { label: '简单', color: '#52c41a', bg: '#f6ffed', border: '#b7eb8f' };
  if (d === 2) return { label: '中等', color: '#faad14', bg: '#fffbe6', border: '#ffe58f' };
  return { label: '困难', color: '#ff4d4f', bg: '#fff2f0', border: '#ffccc7' };
}

function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

// ── SVG Icons (inline) ──
const Icons = {
  prev: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="15 18 9 12 15 6" />
    </svg>
  ),
  next: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="9 6 15 12 9 18" />
    </svg>
  ),
  check: (
    <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#52c41a" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  ),
  cross: (
    <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#ff4d4f" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
      <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  ),
  grip: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="#bbb" strokeWidth="0">
      <circle cx="9" cy="6" r="1.8"/><circle cx="15" cy="6" r="1.8"/>
      <circle cx="9" cy="12" r="1.8"/><circle cx="15" cy="12" r="1.8"/>
      <circle cx="9" cy="18" r="1.8"/><circle cx="15" cy="18" r="1.8"/>
    </svg>
  ),
  timer: (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>
    </svg>
  ),
  exit: (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
    </svg>
  ),
  trophy: (
    <svg width="80" height="80" viewBox="0 0 24 24" fill="none" stroke="#faad14" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/>
      <path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20 7 22"/>
      <path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20 17 22"/>
      <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/>
    </svg>
  ),
  star: (
    <svg width="28" height="28" viewBox="0 0 24 24" fill="#faad14" stroke="#faad14" strokeWidth="1">
      <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
    </svg>
  ),
  link: (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/>
      <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>
    </svg>
  ),
};

// ── Progress Bar ──
function ProgressBar({ current, total, color = '#1677ff' }) {
  const pct = total > 0 ? Math.round((current / total) * 100) : 0;
  return (
    <div style={{ width: '100%', marginBottom: '16px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px', fontSize: '13px', color: '#888' }}>
        <span>{current} / {total}</span>
        <span style={{ fontWeight: 600, color }}>{pct}%</span>
      </div>
      <div style={{ width: '100%', height: '10px', background: '#f0f0f0', borderRadius: '5px', overflow: 'hidden', position: 'relative' }}>
        <div style={{
          height: '100%',
          width: `${pct}%`,
          background: `linear-gradient(90deg, ${color}, ${color}dd)`,
          borderRadius: '5px',
          transition: 'width 0.5s cubic-bezier(0.4,0,0.2,1)',
          position: 'relative',
          boxShadow: `0 0 8px ${color}44`,
        }} />
      </div>
    </div>
  );
}

// ── Difficulty Badge ──
function DifficultyBadge({ difficulty }) {
  const info = getDifficultyInfo(difficulty);
  return (
    <span style={{
      display: 'inline-block',
      padding: '2px 10px',
      borderRadius: '12px',
      fontSize: '12px',
      fontWeight: 600,
      color: info.color,
      background: info.bg,
      border: `1px solid ${info.border}`,
      marginLeft: '10px',
    }}>
      {info.label}
    </span>
  );
}

// ── Timer ──
function Timer({ startTime }) {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    if (!startTime) return;
    const id = setInterval(() => setElapsed(Math.floor((Date.now() - startTime) / 1000)), 1000);
    return () => clearInterval(id);
  }, [startTime]);
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '14px', color: '#888', fontFamily: 'monospace' }}>
      {Icons.timer} {formatTime(elapsed)}
    </span>
  );
}

// ── Answer Feedback Overlay ──
function AnswerFeedback({ isCorrect }) {
  return (
    <div style={{
      position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: isCorrect ? 'rgba(82,196,26,0.12)' : 'rgba(255,77,79,0.12)',
      zIndex: 9999, pointerEvents: 'none',
      animation: 'tv-fadeIn 0.3s ease-out',
    }}>
      <div style={{ animation: 'tv-scaleIn 0.4s cubic-bezier(0.34,1.56,0.64,1)' }}>
        {isCorrect ? Icons.check : Icons.cross}
      </div>
    </div>
  );
}

// ── Study Mode Step View ──
function StudyStepView({ step, index, total, onPrev, onNext, canPrev, canNext, isLast, feedback }) {
  const [animDir, setAnimDir] = useState('right');
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const handlePrev = () => { setAnimDir('left'); onPrev(); };
  const handleNext = () => { setAnimDir('right'); onNext(); };

  const standardContent = step?.standard_content || step?.description || '';
  const warnings = Array.isArray(step?.warnings) ? step.warnings : [];
  const images = Array.isArray(step?.images) ? step.images : [];
  const sheetImage = step?.image_url || '';

  const displayImages = sheetImage ? [sheetImage] : images;

  const getColCount = (count) => {
    if (count <= 2) return count;
    if (count <= 4) return 2;
    return 3;
  };

  const getGridCols = (count) => {
    const cols = getColCount(count);
    return `repeat(${cols}, 1fr)`;
  };

  return (
    <div style={{
      animation: animDir === 'right' ? 'tv-slideLeft 0.4s ease-out' : 'tv-slideRight 0.4s ease-out',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '14px', marginBottom: '24px' }}>
        <div style={{
          width: '44px', height: '44px', borderRadius: '12px',
          background: 'linear-gradient(135deg, #1677ff, #4096ff)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          color: '#fff', fontWeight: 700, fontSize: '18px', flexShrink: 0,
          boxShadow: '0 4px 12px rgba(22,119,255,0.3)',
        }}>
          {index + 1}
        </div>
        <div style={{ flex: 1 }}>
          <h2 style={{ margin: 0, fontSize: '20px', color: '#1a1a1a', fontWeight: 700 }}>{step?.title}</h2>
          <div style={{ display: 'flex', gap: '8px', marginTop: '4px' }}>
            {Boolean(step?.station_no) && (
              <span style={{ padding: '1px 8px', borderRadius: '4px', fontSize: '12px', background: '#f0f0f0', color: '#666' }}>
                工位 {step.station_no}
              </span>
            )}
            {step?.has_hotspot === 1 && (
              <span style={{ padding: '1px 8px', borderRadius: '4px', fontSize: '12px', background: '#fff7e6', color: '#d46b08' }}>
                🔥 考核点
              </span>
            )}
          </div>
        </div>
      </div>

      {Boolean(standardContent) && (
        <div style={{ marginBottom: '24px' }}>
          <h3 style={{ margin: '0 0 12px 0', fontSize: '16px', color: '#1677ff', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '8px' }}>
            📋 标准作业内容
          </h3>
          <div style={{
            background: '#fafafa',
            borderRadius: '10px',
            padding: '16px 20px',
            border: '1px solid #f0f0f0',
          }}>
            <div style={{
              color: '#333',
              lineHeight: '1.9',
              fontSize: '15px',
              whiteSpace: 'pre-wrap',
            }}>
              {standardContent.split('\n').map((line, lineIdx) => {
                const isWarning = line.includes('注意：') || line.includes('注意:');
                const isDeviceParam = line.includes('*PACK') || line.includes('*SPC') || 
                                      line.includes('焊接时间') || line.includes('焊接能量') ||
                                      line.includes('镭雕时间') || line.includes('镭雕功率');
                return (
                  <div key={lineIdx} style={{ 
                    color: isWarning ? '#0958d9' : (isDeviceParam ? '#555' : '#333'),
                    fontWeight: isWarning ? 500 : 'normal',
                  }}>
                    {line || '\u00A0'}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {displayImages.length > 0 && (
        <div style={{ marginBottom: '24px' }}>
          <h3 style={{ margin: '0 0 12px 0', fontSize: '16px', color: '#1677ff', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '8px' }}>
            📷 标准作业图片示意
          </h3>
          {displayImages.length === 1 ? (
            <div style={{
              border: '1px solid #d9d9d9',
              borderRadius: '4px',
              overflow: 'hidden',
              background: '#fff',
              cursor: 'zoom-in',
              position: 'relative',
            }}
              onClick={() => setLightboxOpen(true)}
            >
              <img
                src={displayImages[0]}
                alt=""
                style={{
                  width: '100%',
                  display: 'block',
                }}
              />
              <div style={{
                position: 'absolute',
                bottom: '8px',
                right: '8px',
                background: 'rgba(0,0,0,0.5)',
                color: '#fff',
                padding: '2px 8px',
                borderRadius: '4px',
                fontSize: '12px',
              }}>🔍 点击放大</div>
            </div>
          ) : (
            <div style={{
              display: 'grid',
              gridTemplateColumns: getGridCols(displayImages.length),
              gap: '0',
              border: '1px solid #d9d9d9',
              borderRadius: '4px',
              overflow: 'hidden',
              background: '#fff',
            }}>
              {displayImages.map((imgUrl, imgIdx) => (
                <div key={imgIdx} style={{
                  overflow: 'hidden',
                  aspectRatio: displayImages.length <= 2 ? '4/3' : '1/1',
                  borderRight: imgIdx % getColCount(displayImages.length) !== getColCount(displayImages.length) - 1 ? '1px solid #f0f0f0' : 'none',
                  borderBottom: imgIdx < displayImages.length - getColCount(displayImages.length) ? '1px solid #f0f0f0' : 'none',
                }}>
                  <img
                    src={imgUrl}
                    alt=""
                    style={{
                      width: '100%',
                      height: '100%',
                      display: 'block',
                      objectFit: 'cover',
                    }}
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {warnings.length > 0 && (
        <div style={{ marginBottom: '24px' }}>
          <h3 style={{ margin: '0 0 12px 0', fontSize: '16px', color: '#1677ff', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '8px' }}>
            ⚠️ 注意事项
          </h3>
          <div style={{
            background: '#e6f4ff',
            borderRadius: '10px',
            padding: '16px 20px',
            border: '1px solid #91caff',
          }}>
            {warnings.map((warning, wIdx) => (
              <div key={wIdx} style={{
                color: '#0958d9',
                lineHeight: '1.8',
                fontSize: '14px',
                padding: '4px 0',
                display: 'flex',
                alignItems: 'flex-start',
                gap: '8px',
              }}>
                <span style={{ color: '#faad14', fontWeight: 'bold', flexShrink: 0 }}>•</span>
                <span>{warning}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {feedback && (
        <div style={{
          padding: '16px 20px',
          borderRadius: '10px',
          marginBottom: '20px',
          textAlign: 'center',
          fontWeight: 600,
          fontSize: '15px',
          background: feedback.type === 'correct' ? '#f6ffed' : '#fff2f0',
          color: feedback.type === 'correct' ? '#52c41a' : '#ff4d4f',
          border: `1px solid ${feedback.type === 'correct' ? '#b7eb8f' : '#ffccc7'}`,
          animation: 'tv-fadeInUp 0.3s ease-out',
        }}>
          <div>{feedback.message}</div>
          {Boolean(feedback.hint) && <div style={{ color: '#faad14', fontSize: '13px', fontWeight: 400, marginTop: '6px' }}>💡 提示：{feedback.hint}</div>}
        </div>
      )}

      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        gap: '6px', marginBottom: '20px',
      }}>
        {Array.from({ length: total }, (_, i) => (
          <div key={i} style={{
            width: i === index ? '24px' : '8px',
            height: '8px',
            borderRadius: '4px',
            background: i === index ? '#1677ff' : i < index ? '#1677ff88' : '#e0e0e0',
            transition: 'all 0.3s ease',
          }} />
        ))}
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          {step?.has_hotspot === 1 && feedback?.type !== 'correct' && (
            <button
              onClick={onNext}
              style={{
                padding: '8px 16px', borderRadius: '8px', border: '1px solid #d9d9d9',
                background: '#fff', color: '#888', cursor: 'pointer', fontSize: '14px',
                transition: 'all 0.2s',
              }}
            >
              跳过此步 →
            </button>
          )}
        </div>
        <div style={{ display: 'flex', gap: '12px' }}>
          {Boolean(canPrev) && (
            <button
              onClick={handlePrev}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: '6px',
                padding: '10px 20px', borderRadius: '10px', border: '1px solid #d9d9d9',
                background: '#fff', color: '#555', cursor: 'pointer', fontSize: '14px',
                fontWeight: 500, transition: 'all 0.2s',
              }}
            >
              {Icons.prev} 上一步
            </button>
          )}
          {(step?.has_hotspot !== 1 || feedback?.type === 'correct') ? (
            <button
              onClick={handleNext}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: '6px',
                padding: '10px 24px', borderRadius: '10px', border: 'none',
                background: 'linear-gradient(135deg, #1677ff, #4096ff)',
                color: '#fff', cursor: 'pointer', fontSize: '15px',
                fontWeight: 600, transition: 'all 0.2s',
                boxShadow: '0 4px 12px rgba(22,119,255,0.3)',
              }}
            >
              {isLast ? '完成学习' : '下一步'} {Icons.next}
            </button>
          ) : (
            <button
              disabled
              style={{
                display: 'inline-flex', alignItems: 'center', gap: '6px',
                padding: '10px 24px', borderRadius: '10px', border: 'none',
                background: '#d9d9d9', color: '#999', cursor: 'not-allowed', fontSize: '15px',
                fontWeight: 500,
              }}
            >
              请点击正确区域
            </button>
          )}
        </div>
      </div>
      {lightboxOpen && (
        <div
          onClick={() => setLightboxOpen(false)}
          style={{
            position: 'fixed',
            top: 0, left: 0, right: 0, bottom: 0,
            background: 'rgba(0,0,0,0.85)',
            zIndex: 10000,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'zoom-out',
            padding: '20px',
          }}
        >
          <img
            src={displayImages[0]}
            alt=""
            onClick={(e) => e.stopPropagation()}
            style={{
              maxWidth: '100%',
              maxHeight: '100%',
              objectFit: 'contain',
              borderRadius: '4px',
              boxShadow: '0 4px 24px rgba(0,0,0,0.5)',
            }}
          />
          <div style={{
            position: 'absolute',
            top: '20px',
            right: '20px',
            background: 'rgba(255,255,255,0.2)',
            color: '#fff',
            width: '36px',
            height: '36px',
            borderRadius: '50%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: '20px',
            cursor: 'pointer',
          }}
            onClick={() => setLightboxOpen(false)}
          >✕</div>
        </div>
      )}
    </div>
  );
}

// ── Sort Question (Drag & Drop) ──
function SortQuestion({ question, answered, onAnswer }) {
  const [items, setItems] = useState(() => {
    // Initially shuffle the options
    const indices = question.options.map((_, i) => i);
    return shuffleArray(indices);
  });
  const [dragIdx, setDragIdx] = useState(null);
  const [submitted, setSubmitted] = useState(false);
  const [correctOrder, setCorrectOrder] = useState([]);

  useEffect(() => {
    if (answered) {
      const answerStr = parseAnswer(question.answer);
      setCorrectOrder(answerStr.split(',').map(Number));
      setSubmitted(true);
    }
  }, [answered, question.answer]);

  const handleDragStart = (e, idx) => {
    setDragIdx(idx);
    e.dataTransfer.effectAllowed = 'move';
    e.currentTarget.classList.add('tv-dragging');
  };

  const handleDragEnd = (e) => {
    e.currentTarget.classList.remove('tv-dragging');
    setDragIdx(null);
  };

  const handleDragOver = (e, idx) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
  };

  const handleDrop = (e, dropIdx) => {
    e.preventDefault();
    if (dragIdx === null || dragIdx === dropIdx) return;
    const newItems = [...items];
    const [moved] = newItems.splice(dragIdx, 1);
    newItems.splice(dropIdx, 0, moved);
    setItems(newItems);
    setDragIdx(null);
  };

  const handleSubmit = () => {
    const userAnswer = items.join(',');
    const correctAnswer = parseAnswer(question.answer);
    const isCorrect = userAnswer === correctAnswer;
    setCorrectOrder(correctAnswer.split(',').map(Number));
    setSubmitted(true);
    onAnswer(userAnswer, isCorrect);
  };

  const isPositionCorrect = (origIdx) => {
    if (!submitted || correctOrder.length === 0) return null;
    const posInUser = items.indexOf(origIdx);
    const posInCorrect = correctOrder.indexOf(origIdx);
    return posInUser === posInCorrect;
  };

  return (
    <div>
      <div style={{ color: '#888', fontSize: '14px', marginBottom: '16px', fontStyle: 'italic' }}>
        🔄 请拖拽下方卡片，将步骤排列为正确顺序
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        {items.map((origIdx, displayIdx) => {
          const posCorrect = isPositionCorrect(origIdx);
          let borderColor = '#e8e8e8';
          let bg = '#fff';
          if (submitted) {
            if (posCorrect) { borderColor = '#52c41a'; bg = '#f6ffed'; }
            else { borderColor = '#ff4d4f'; bg = '#fff2f0'; }
          }
          return (
            <div
              key={origIdx}
              draggable={!submitted}
              onDragStart={e => handleDragStart(e, displayIdx)}
              onDragEnd={handleDragEnd}
              onDragOver={e => handleDragOver(e, displayIdx)}
              onDrop={e => handleDrop(e, displayIdx)}
              style={{
                display: 'flex', alignItems: 'center', gap: '12px',
                padding: '14px 16px',
                background: bg,
                border: `2px solid ${borderColor}`,
                borderRadius: '10px',
                cursor: submitted ? 'default' : 'grab',
                transition: 'all 0.2s',
                boxShadow: dragIdx === displayIdx ? '0 8px 24px rgba(22,119,255,0.2)' : '0 2px 8px rgba(0,0,0,0.06)',
                animation: 'tv-fadeInUp 0.3s ease-out',
              }}
            >
              <div style={{ cursor: submitted ? 'default' : 'grab', color: '#bbb', flexShrink: 0 }}>
                {Icons.grip}
              </div>
              <div style={{
                width: '28px', height: '28px', borderRadius: '8px',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                background: submitted
                  ? posCorrect ? '#52c41a' : '#ff4d4f'
                  : '#f0f5ff',
                color: submitted ? '#fff' : '#1677ff',
                fontWeight: 700, fontSize: '14px', flexShrink: 0,
              }}>
                {submitted ? (posCorrect ? '✓' : '✗') : displayIdx + 1}
              </div>
              <div style={{ flex: 1, fontSize: '15px', fontWeight: 500, color: '#333' }}>
                {question.options[origIdx]}
              </div>
            </div>
          );
        })}
      </div>

      {/* Show correct order after submit */}
      {submitted && (
        <div style={{ marginTop: '16px', padding: '14px 16px', background: '#f6ffed', border: '1px solid #b7eb8f', borderRadius: '10px' }}>
          <div style={{ fontSize: '13px', fontWeight: 600, color: '#52c41a', marginBottom: '8px' }}>✅ 正确顺序：</div>
          {correctOrder.map((origIdx, i) => (
            <div key={i} style={{ fontSize: '14px', color: '#444', padding: '4px 0' }}>
              <span style={{ fontWeight: 600, color: '#1677ff', marginRight: '8px' }}>{i + 1}.</span>
              {question.options[origIdx]}
            </div>
          ))}
        </div>
      )}

      {!submitted && (
        <button
          onClick={handleSubmit}
          style={{
            marginTop: '20px', padding: '12px 32px', borderRadius: '10px', border: 'none',
            background: 'linear-gradient(135deg, #1677ff, #4096ff)',
            color: '#fff', fontSize: '15px', fontWeight: 600, cursor: 'pointer',
            boxShadow: '0 4px 12px rgba(22,119,255,0.3)',
            transition: 'all 0.2s',
          }}
        >
          确认排序
        </button>
      )}
    </div>
  );
}

// ── Scenario Question ──
function ScenarioQuestion({ question, answered, onAnswer }) {
  const [selectedIdx, setSelectedIdx] = useState(null);
  const [showConsequence, setShowConsequence] = useState(false);
  const [consequence, setConsequence] = useState('');
  const [isCorrect, setIsCorrect] = useState(null);

  const scenario = question.interactive_data?.scenario || question.question;
  const consequences = question.interactive_data?.consequences || {};
  const optionIcons = ['🅰️', '🅱️', '🅲', '🅳'];

  useEffect(() => {
    if (answered) {
      const ans = parseAnswer(question.answer);
      const ansLetter = ans.charAt(0);
      const ansIdx = ansLetter.charCodeAt(0) - 65;
      setSelectedIdx(ansIdx);
      setIsCorrect(ansIdx === ansIdx); // will be set from answered
      setShowConsequence(true);
    }
  }, [answered, question.answer]);

  const handleSelect = (idx) => {
    if (showConsequence) return;
    const letter = String.fromCharCode(65 + idx);
    setSelectedIdx(idx);
    setShowConsequence(true);

    const con = consequences[idx] || consequences[letter] || '';
    setConsequence(con);

    const correctAnswer = parseAnswer(question.answer);
    const correct = letter === correctAnswer;
    setIsCorrect(correct);
    onAnswer(letter, correct);
  };

  return (
    <div>
      {/* Scenario Description */}
      <div style={{
        background: 'linear-gradient(135deg, #1a1a2e, #16213e)',
        color: '#fff',
        padding: '24px',
        borderRadius: '14px',
        marginBottom: '24px',
        position: 'relative',
        overflow: 'hidden',
        boxShadow: '0 8px 24px rgba(0,0,0,0.15)',
      }}>
        <div style={{ position: 'absolute', top: '-20px', right: '-10px', fontSize: '80px', opacity: 0.08 }}>🎭</div>
        <div style={{ fontSize: '12px', color: '#aaa', marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '2px' }}>情景描述</div>
        <div style={{ fontSize: '16px', lineHeight: '1.8', fontWeight: 400, whiteSpace: 'pre-wrap' }}>
          {scenario}
        </div>
      </div>

      {/* Options */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
        {(question.options || []).map((opt, i) => {
          let borderColor = '#e8e8e8';
          let bg = '#fff';
          let shadow = '0 2px 8px rgba(0,0,0,0.06)';
          if (showConsequence && selectedIdx === i) {
            if (isCorrect) {
              borderColor = '#52c41a'; bg = '#f6ffed'; shadow = '0 4px 16px rgba(82,196,26,0.2)';
            } else {
              borderColor = '#ff4d4f'; bg = '#fff2f0'; shadow = '0 4px 16px rgba(255,77,79,0.2)';
            }
          } else if (showConsequence) {
            bg = '#fafafa';
          }
          return (
            <div
              key={i}
              onClick={() => handleSelect(i)}
              style={{
                padding: '20px 16px',
                border: `2px solid ${borderColor}`,
                borderRadius: '14px',
                background: bg,
                cursor: showConsequence ? 'default' : 'pointer',
                transition: 'all 0.3s',
                boxShadow: shadow,
                animation: 'tv-fadeInUp 0.3s ease-out',
                textAlign: 'center',
                ...(showConsequence && selectedIdx === i && !isCorrect ? { animation: 'tv-shake 0.5s ease-in-out' } : {}),
                ...(showConsequence && selectedIdx === i && isCorrect ? { animation: 'tv-glowGreen 0.8s ease-out' } : {}),
              }}
            >
              <div style={{ fontSize: '32px', marginBottom: '8px' }}>{optionIcons[i]}</div>
              <div style={{ fontSize: '15px', fontWeight: 500, color: '#333' }}>{opt}</div>
            </div>
          );
        })}
      </div>

      {/* Consequence Feedback */}
      {showConsequence && consequence && (
        <div style={{
          marginTop: '20px',
          padding: '18px 20px',
          borderRadius: '12px',
          background: isCorrect
            ? 'linear-gradient(135deg, #f6ffed, #d9f7be)'
            : 'linear-gradient(135deg, #fff2f0, #ffccc7)',
          border: `1px solid ${isCorrect ? '#b7eb8f' : '#ffccc7'}`,
          animation: 'tv-fadeInUp 0.4s ease-out',
        }}>
          <div style={{ fontSize: '16px', fontWeight: 600, color: isCorrect ? '#52c41a' : '#ff4d4f', marginBottom: '6px' }}>
            {isCorrect ? '✅ 选择正确！' : '❌ 选择有误'}
          </div>
          <div style={{ fontSize: '14px', color: '#555', lineHeight: '1.7' }}>{consequence}</div>
          {question.explanation && (
            <div style={{ fontSize: '13px', color: '#888', marginTop: '8px', fontStyle: 'italic' }}>
              💡 解析：{question.explanation}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Match Question (Click to pair) ──
function MatchQuestion({ question, answered, onAnswer }) {
  const leftItems = question.interactive_data?.leftItems || [];
  const rightItems = question.interactive_data?.rightItems || [];
  const [shuffledRight, setShuffledRight] = useState(() => shuffleArray(rightItems.map((_, i) => i)));
  const [pairs, setPairs] = useState({}); // leftIdx -> rightOriginalIdx
  const [selectedLeft, setSelectedLeft] = useState(null);
  const [lines, setLines] = useState([]);
  const containerRef = useRef(null);
  const leftRefs = useRef({});
  const rightRefs = useRef({});
  const [submitted, setSubmitted] = useState(false);
  const [correctPairs, setCorrectPairs] = useState([]);

  useEffect(() => {
    if (answered) {
      setSubmitted(true);
      const answerStr = parseAnswer(question.answer);
      setCorrectPairs(answerStr.split(',').map(p => {
        const [l, r] = p.split('-').map(Number);
        return { left: l, right: r };
      }));
    }
  }, [answered, question.answer]);

  const handleLeftClick = (idx) => {
    if (submitted) return;
    if (pairs[idx] !== undefined) {
      // Remove existing pair
      const newPairs = { ...pairs };
      delete newPairs[idx];
      setPairs(newPairs);
      updateLines(newPairs);
    }
    setSelectedLeft(idx);
  };

  const handleRightClick = (displayIdx) => {
    if (submitted || selectedLeft === null) return;
    const rightOrigIdx = shuffledRight[displayIdx];
    // Remove any existing pair pointing to this right item
    const newPairs = { ...pairs };
    Object.keys(newPairs).forEach(k => {
      if (newPairs[k] === rightOrigIdx) delete newPairs[k];
    });
    newPairs[selectedLeft] = rightOrigIdx;
    setPairs(newPairs);
    setSelectedLeft(null);
    updateLines(newPairs);
  };

  const updateLines = (currentPairs) => {
    // Calculate line positions from DOM refs
    if (!containerRef.current) return;
    const containerRect = containerRef.current.getBoundingClientRect();
    const newLines = [];
    Object.entries(currentPairs).forEach(([leftIdx, rightOrigIdx]) => {
      const leftEl = leftRefs.current[leftIdx];
      const rightDisplayIdx = shuffledRight.indexOf(rightOrigIdx);
      const rightEl = rightRefs.current[rightDisplayIdx];
      if (leftEl && rightEl) {
        const lr = leftEl.getBoundingClientRect();
        const rr = rightEl.getBoundingClientRect();
        newLines.push({
          x1: lr.right - containerRect.left,
          y1: lr.top + lr.height / 2 - containerRect.top,
          x2: rr.left - containerRect.left,
          y2: rr.top + rr.height / 2 - containerRect.top,
          leftIdx: Number(leftIdx),
          rightIdx: rightOrigIdx,
        });
      }
    });
    setLines(newLines);
  };

  const isPairCorrect = (leftIdx, rightOrigIdx) => {
    if (!submitted || correctPairs.length === 0) return null;
    return correctPairs.some(p => p.left === leftIdx && p.right === rightOrigIdx);
  };

  const handleSubmit = () => {
    if (Object.keys(pairs).length < leftItems.length) return;
    const answerStr = parseAnswer(question.answer);
    const userPairs = Object.entries(pairs).map(([l, r]) => `${l}-${r}`);
    const userAnswer = userPairs.join(',');
    const isCorrect = userAnswer === answerStr;
    setSubmitted(true);
    setCorrectPairs(answerStr.split(',').map(p => {
      const [l, r] = p.split('-').map(Number);
      return { left: l, right: r };
    }));
    onAnswer(userAnswer, isCorrect);
  };

  return (
    <div>
      <div style={{ color: '#888', fontSize: '14px', marginBottom: '16px', fontStyle: 'italic' }}>
        🔗 请点击左侧项目，再点击右侧对应项目进行配对
      </div>
      <div ref={containerRef} style={{ position: 'relative', display: 'flex', gap: '60px', justifyContent: 'center' }}>
        {/* Left Column */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', flexShrink: 0, width: '200px' }}>
          {leftItems.map((item, i) => {
            const isSelected = selectedLeft === i;
            const isPaired = pairs[i] !== undefined;
            const pairCorrect = isPaired ? isPairCorrect(i, pairs[i]) : null;
            let borderColor = '#e8e8e8';
            let bg = '#fff';
            if (submitted && isPaired) {
              borderColor = pairCorrect ? '#52c41a' : '#ff4d4f';
              bg = pairCorrect ? '#f6ffed' : '#fff2f0';
            } else if (isSelected) {
              borderColor = '#1677ff'; bg = '#e6f4ff';
            } else if (isPaired) {
              borderColor = '#4096ff'; bg = '#f0f5ff';
            }
            return (
              <div
                key={i}
                ref={el => leftRefs.current[i] = el}
                onClick={() => handleLeftClick(i)}
                style={{
                  padding: '14px 16px',
                  border: `2px solid ${borderColor}`,
                  borderRadius: '10px',
                  background: bg,
                  cursor: submitted ? 'default' : 'pointer',
                  transition: 'all 0.2s',
                  fontWeight: 500, fontSize: '14px',
                  boxShadow: isSelected ? '0 4px 12px rgba(22,119,255,0.2)' : '0 2px 6px rgba(0,0,0,0.04)',
                }}
              >
                {item}
                {isPaired && !submitted && (
                  <span style={{ marginLeft: '8px', fontSize: '12px', color: '#1677ff' }}>{Icons.link}</span>
                )}
              </div>
            );
          })}
        </div>

        {/* SVG Lines */}
        <svg style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', pointerEvents: 'none', zIndex: 5 }}>
          {lines.map((line, i) => {
            const correct = isPairCorrect(line.leftIdx, line.rightIdx);
            const color = submitted ? (correct ? '#52c41a' : '#ff4d4f') : '#1677ff';
            return (
              <line
                key={i}
                x1={line.x1} y1={line.y1}
                x2={line.x2} y2={line.y2}
                stroke={color}
                strokeWidth="2.5"
                strokeDasharray={submitted ? '0' : '6 4'}
                style={{
                  strokeDashoffset: 0,
                  transition: 'stroke 0.3s',
                }}
              />
            );
          })}
        </svg>

        {/* Right Column */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', flexShrink: 0, width: '200px' }}>
          {shuffledRight.map((origIdx, displayIdx) => {
            const isPairedWith = Object.entries(pairs).find(([, r]) => r === origIdx);
            const pairCorrect = isPairedWith ? isPairCorrect(Number(isPairedWith[0]), origIdx) : null;
            let borderColor = '#e8e8e8';
            let bg = '#fff';
            if (submitted && isPairedWith) {
              borderColor = pairCorrect ? '#52c41a' : '#ff4d4f';
              bg = pairCorrect ? '#f6ffed' : '#fff2f0';
            } else if (isPairedWith) {
              borderColor = '#4096ff'; bg = '#f0f5ff';
            }
            return (
              <div
                key={displayIdx}
                ref={el => rightRefs.current[displayIdx] = el}
                onClick={() => handleRightClick(displayIdx)}
                style={{
                  padding: '14px 16px',
                  border: `2px solid ${borderColor}`,
                  borderRadius: '10px',
                  background: bg,
                  cursor: submitted ? 'default' : (selectedLeft !== null ? 'pointer' : 'default'),
                  transition: 'all 0.2s',
                  fontWeight: 500, fontSize: '14px',
                  boxShadow: '0 2px 6px rgba(0,0,0,0.04)',
                  opacity: selectedLeft !== null || isPairedWith ? 1 : 0.6,
                }}
              >
                {rightItems[origIdx]}
              </div>
            );
          })}
        </div>
      </div>

      {/* Correct pairs after submit */}
      {submitted && correctPairs.length > 0 && (
        <div style={{ marginTop: '20px', padding: '14px 16px', background: '#f6ffed', border: '1px solid #b7eb8f', borderRadius: '10px' }}>
          <div style={{ fontSize: '13px', fontWeight: 600, color: '#52c41a', marginBottom: '8px' }}>✅ 正确配对：</div>
          {correctPairs.map((p, i) => (
            <div key={i} style={{ fontSize: '14px', color: '#444', padding: '3px 0' }}>
              <span style={{ fontWeight: 600, color: '#1677ff' }}>{leftItems[p.left]}</span>
              <span style={{ margin: '0 8px', color: '#bbb' }}>⟷</span>
              <span style={{ fontWeight: 600, color: '#1677ff' }}>{rightItems[p.right]}</span>
            </div>
          ))}
        </div>
      )}

      {!submitted && (
        <button
          onClick={handleSubmit}
          disabled={Object.keys(pairs).length < leftItems.length}
          style={{
            marginTop: '20px', padding: '12px 32px', borderRadius: '10px', border: 'none',
            background: Object.keys(pairs).length < leftItems.length ? '#d9d9d9' : 'linear-gradient(135deg, #1677ff, #4096ff)',
            color: Object.keys(pairs).length < leftItems.length ? '#999' : '#fff',
            fontSize: '15px', fontWeight: 600,
            cursor: Object.keys(pairs).length < leftItems.length ? 'not-allowed' : 'pointer',
            boxShadow: Object.keys(pairs).length < leftItems.length ? 'none' : '0 4px 12px rgba(22,119,255,0.3)',
            transition: 'all 0.2s',
          }}
        >
          确认配对 ({Object.keys(pairs).length}/{leftItems.length})
        </button>
      )}
    </div>
  );
}

// ── Single Choice Question (Enhanced) ──
function SingleQuestion({ question, answered, onAnswer }) {
  const [selectedIdx, setSelectedIdx] = useState(null);
  const optionIcons = ['🅰️', '🅱️', '🅲', '🅳', '🅴', '🅵'];

  useEffect(() => {
    if (answered) {
      const ans = parseAnswer(question.answer);
      const idx = ans.charCodeAt(0) - 65;
      setSelectedIdx(idx);
    }
  }, [answered, question.answer]);

  const handleSelect = (idx) => {
    if (answered) return;
    const letter = String.fromCharCode(65 + idx);
    setSelectedIdx(idx);
    const correctAnswer = parseAnswer(question.answer);
    const isCorrect = letter === correctAnswer;
    onAnswer(letter, isCorrect);
  };

  const correctIdx = parseAnswer(question.answer).charCodeAt(0) - 65;

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
      {(question.options || []).map((opt, i) => {
        const isSelected = selectedIdx === i;
        const isCorrectOpt = i === correctIdx;
        let borderColor = '#e8e8e8';
        let bg = '#fff';
        let shadow = '0 2px 8px rgba(0,0,0,0.06)';
        if (answered) {
          if (isCorrectOpt) {
            borderColor = '#52c41a'; bg = '#f6ffed'; shadow = '0 4px 16px rgba(82,196,26,0.15)';
          } else if (isSelected && !isCorrectOpt) {
            borderColor = '#ff4d4f'; bg = '#fff2f0'; shadow = '0 4px 16px rgba(255,77,79,0.15)';
          }
        } else if (isSelected) {
          borderColor = '#1677ff'; bg = '#e6f4ff'; shadow = '0 4px 12px rgba(22,119,255,0.2)';
        }
        return (
          <div
            key={i}
            onClick={() => handleSelect(i)}
            style={{
              padding: '20px 16px',
              border: `2px solid ${borderColor}`,
              borderRadius: '14px',
              background: bg,
              cursor: answered ? 'default' : 'pointer',
              transition: 'all 0.3s',
              boxShadow: shadow,
              animation: `tv-fadeInUp 0.3s ease-out ${i * 0.05}s both`,
              textAlign: 'center',
              ...(answered && isSelected && !isCorrectOpt ? { animation: 'tv-shake 0.5s ease-in-out' } : {}),
              ...(answered && isCorrectOpt ? { animation: 'tv-glowGreen 0.8s ease-out' } : {}),
            }}
          >
            <div style={{ fontSize: '28px', marginBottom: '8px' }}>{optionIcons[i] || String.fromCharCode(65 + i)}</div>
            <div style={{ fontSize: '15px', fontWeight: 500, color: '#333' }}>{opt}</div>
          </div>
        );
      })}
    </div>
  );
}

// ── Judge Question (True/False) ──
function JudgeQuestion({ question, answered, onAnswer }) {
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    if (answered) {
      setSelected(answered.answer);
    }
  }, [answered]);

  const handleSelect = (value) => {
    if (answered) return;
    setSelected(value);
    const correctAnswer = parseAnswer(question.answer);
    const isTrueAns = correctAnswer === 'true' || correctAnswer === 'A' || correctAnswer === '对' || correctAnswer === '正确';
    const userSaysTrue = value === 'true' || value === 'A';
    const isCorrect = userSaysTrue === isTrueAns;
    onAnswer(value, isCorrect);
  };

  const correctAnswer = parseAnswer(question.answer);
  const isTrue = correctAnswer === 'true' || correctAnswer === 'A' || correctAnswer === '对' || correctAnswer === '正确';

  return (
    <div style={{ display: 'flex', gap: '20px', justifyContent: 'center', padding: '20px 0' }}>
      {/* True Button */}
      <div
        onClick={() => handleSelect('true')}
        style={{
          flex: 1, maxWidth: '240px',
          padding: '32px 20px',
          border: `3px solid ${
            answered
              ? (isTrue ? '#52c41a' : (selected === 'true' ? '#ff4d4f' : '#e8e8e8'))
              : (selected === 'true' ? '#1677ff' : '#e8e8e8')
          }`,
          borderRadius: '18px',
          background: answered
            ? (isTrue ? 'linear-gradient(135deg, #f6ffed, #d9f7be)' : (selected === 'true' ? '#fff2f0' : '#fafafa'))
            : (selected === 'true' ? '#e6f4ff' : '#fff'),
          cursor: answered ? 'default' : 'pointer',
          transition: 'all 0.3s',
          textAlign: 'center',
          boxShadow: answered && isTrue
            ? '0 8px 24px rgba(82,196,26,0.2)'
            : answered && selected === 'true' && !isTrue
              ? '0 8px 24px rgba(255,77,79,0.2)'
              : '0 4px 12px rgba(0,0,0,0.06)',
          animation: answered && selected === 'true' && !isTrue ? 'tv-shake 0.5s ease-in-out' : 'tv-fadeInUp 0.3s ease-out',
        }}
      >
        <div style={{ fontSize: '52px', marginBottom: '8px' }}>✅</div>
        <div style={{ fontSize: '18px', fontWeight: 700, color: '#333' }}>正确</div>
      </div>

      {/* False Button */}
      <div
        onClick={() => handleSelect('false')}
        style={{
          flex: 1, maxWidth: '240px',
          padding: '32px 20px',
          border: `3px solid ${
            answered
              ? (!isTrue ? '#52c41a' : (selected === 'false' ? '#ff4d4f' : '#e8e8e8'))
              : (selected === 'false' ? '#1677ff' : '#e8e8e8')
          }`,
          borderRadius: '18px',
          background: answered
            ? (!isTrue ? 'linear-gradient(135deg, #f6ffed, #d9f7be)' : (selected === 'false' ? '#fff2f0' : '#fafafa'))
            : (selected === 'false' ? '#e6f4ff' : '#fff'),
          cursor: answered ? 'default' : 'pointer',
          transition: 'all 0.3s',
          textAlign: 'center',
          boxShadow: answered && !isTrue
            ? '0 8px 24px rgba(82,196,26,0.2)'
            : answered && selected === 'false' && isTrue
              ? '0 8px 24px rgba(255,77,79,0.2)'
              : '0 4px 12px rgba(0,0,0,0.06)',
          animation: answered && selected === 'false' && isTrue ? 'tv-shake 0.5s ease-in-out' : 'tv-fadeInUp 0.3s ease-out 0.1s both',
        }}
      >
        <div style={{ fontSize: '52px', marginBottom: '8px' }}>❌</div>
        <div style={{ fontSize: '18px', fontWeight: 700, color: '#333' }}>错误</div>
      </div>
    </div>
  );
}

// ── Multiple Choice Question ──
function MultiQuestion({ question, answered, onAnswer }) {
  const [selected, setSelected] = useState([]);
  const [submitted, setSubmitted] = useState(false);
  const optionIcons = ['🅰️', '🅱️', '🅲', '🅳', '🅴', '🅵'];

  useEffect(() => {
    if (answered) {
      const ans = parseAnswer(question.answer);
      setSelected(ans.split(',').map(s => s.trim().charCodeAt(0) - 65));
      setSubmitted(true);
    }
  }, [answered, question.answer]);

  const toggleOption = (idx) => {
    if (submitted) return;
    if (selected.includes(idx)) {
      setSelected(selected.filter(i => i !== idx));
    } else {
      setSelected([...selected, idx]);
    }
  };

  const handleSubmit = () => {
    if (selected.length === 0) return;
    const userAnswer = selected.sort((a, b) => a - b).map(i => String.fromCharCode(65 + i)).join(',');
    const correctAnswer = parseAnswer(question.answer).split(',').map(s => s.trim()).sort().join(',');
    const isCorrect = userAnswer === correctAnswer;
    setSubmitted(true);
    onAnswer(userAnswer, isCorrect);
  };

  const correctIndices = parseAnswer(question.answer).split(',').map(s => s.trim().charCodeAt(0) - 65);

  return (
    <div>
      <div style={{ color: '#888', fontSize: '14px', marginBottom: '16px', fontStyle: 'italic' }}>
        ☑️ 多选题：请选择所有正确答案（可多选）
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '20px' }}>
        {(question.options || []).map((opt, i) => {
          const isSelected = selected.includes(i);
          const isCorrectOpt = correctIndices.includes(i);
          let borderColor = '#e8e8e8';
          let bg = '#fff';
          let shadow = '0 2px 8px rgba(0,0,0,0.06)';
          let checkIcon = '';
          if (submitted) {
            if (isCorrectOpt) {
              borderColor = '#52c41a'; bg = '#f6ffed'; shadow = '0 4px 16px rgba(82,196,26,0.15)';
              checkIcon = '✓';
            } else if (isSelected && !isCorrectOpt) {
              borderColor = '#ff4d4f'; bg = '#fff2f0'; shadow = '0 4px 16px rgba(255,77,79,0.15)';
              checkIcon = '✗';
            }
          } else if (isSelected) {
            borderColor = '#1677ff'; bg = '#e6f4ff'; shadow = '0 4px 12px rgba(22,119,255,0.2)';
            checkIcon = '✓';
          }
          return (
            <div
              key={i}
              onClick={() => toggleOption(i)}
              style={{
                padding: '16px',
                border: `2px solid ${borderColor}`,
                borderRadius: '14px',
                background: bg,
                cursor: submitted ? 'default' : 'pointer',
                transition: 'all 0.3s',
                boxShadow: shadow,
                animation: `tv-fadeInUp 0.3s ease-out ${i * 0.05}s both`,
                position: 'relative',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{
                  width: '32px', height: '32px', borderRadius: '8px',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  background: isSelected ? (submitted ? (isCorrectOpt ? '#52c41a' : '#ff4d4f') : '#1677ff') : '#f0f0f0',
                  color: isSelected ? '#fff' : '#999',
                  fontWeight: 700, fontSize: '16px', flexShrink: 0,
                  transition: 'all 0.2s',
                }}>
                  {checkIcon || (isSelected ? '✓' : optionIcons[i])}
                </div>
                <div style={{ fontSize: '15px', fontWeight: 500, color: '#333', flex: 1 }}>{opt}</div>
              </div>
            </div>
          );
        })}
      </div>
      {!submitted && (
        <button
          onClick={handleSubmit}
          disabled={selected.length === 0}
          style={{
            padding: '12px 32px', borderRadius: '10px', border: 'none',
            background: selected.length === 0 ? '#d9d9d9' : 'linear-gradient(135deg, #1677ff, #4096ff)',
            color: selected.length === 0 ? '#999' : '#fff',
            fontSize: '15px', fontWeight: 600,
            cursor: selected.length === 0 ? 'not-allowed' : 'pointer',
            boxShadow: selected.length === 0 ? 'none' : '0 4px 12px rgba(22,119,255,0.3)',
            transition: 'all 0.2s',
          }}
        >
          确认提交 ({selected.length}项已选)
        </button>
      )}
    </div>
  );
}

// ── Fill in the Blank Question ──
function FillBlankQuestion({ question, answered, onAnswer }) {
  const [input, setInput] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [isCorrect, setIsCorrect] = useState(false);
  const blanks = question.interactive_data?.blanks || [{ answer: question.answer, hint: '' }];
  const [answers, setAnswers] = useState(blanks.map(() => ''));

  useEffect(() => {
    if (answered) {
      setSubmitted(true);
      setIsCorrect(answered.isCorrect);
      try {
        const parsed = JSON.parse(answered.answer);
        if (Array.isArray(parsed)) setAnswers(parsed);
        else setAnswers([answered.answer]);
      } catch(e) {
        setAnswers([answered.answer]);
      }
    }
  }, [answered]);

  const handleSubmit = () => {
    const userAnswer = answers.map(a => a.trim());
    const correctAnswers = blanks.map(b => String(b.answer).trim().toLowerCase());
    const allCorrect = userAnswer.every((a, i) => a.toLowerCase() === correctAnswers[i]);
    setIsCorrect(allCorrect);
    setSubmitted(true);
    onAnswer(JSON.stringify(userAnswer), allCorrect);
  };

  const renderQuestion = () => {
    const text = question.question;
    const parts = text.split(/_{2,}/);
    const result = [];
    parts.forEach((part, i) => {
      result.push(<span key={`t${i}`}>{part}</span>);
      if (i < parts.length - 1) {
        const blankIdx = i;
        const correctAns = blanks[blankIdx]?.answer;
        let inputBorder = '#d9d9d9';
        let inputBg = '#fff';
        if (submitted) {
          const ua = answers[blankIdx]?.trim().toLowerCase();
          const ca = String(correctAns).trim().toLowerCase();
          if (ua === ca) { inputBorder = '#52c41a'; inputBg = '#f6ffed'; }
          else { inputBorder = '#ff4d4f'; inputBg = '#fff2f0'; }
        }
        result.push(
          <span key={`b${i}`} style={{ display: 'inline-flex', alignItems: 'center', margin: '0 4px' }}>
            <input
              type="text"
              value={answers[blankIdx] || ''}
              onChange={e => {
                if (submitted) return;
                const newAnswers = [...answers];
                newAnswers[blankIdx] = e.target.value;
                setAnswers(newAnswers);
              }}
              disabled={submitted}
              placeholder={blanks[blankIdx]?.hint || '填写答案'}
              style={{
                width: '120px',
                padding: '6px 10px',
                border: `2px solid ${inputBorder}`,
                borderRadius: '8px',
                fontSize: '15px',
                fontWeight: 500,
                textAlign: 'center',
                background: inputBg,
                outline: 'none',
                transition: 'all 0.2s',
              }}
            />
          </span>
        );
      }
    });
    return result;
  };

  return (
    <div>
      <div style={{ color: '#888', fontSize: '14px', marginBottom: '16px', fontStyle: 'italic' }}>
        ✏️ 填空题：请在空白处填写正确答案
      </div>
      <div style={{
        fontSize: '16px', lineHeight: '2.2', color: '#333',
        padding: '20px', background: '#fafafa', borderRadius: '12px',
        marginBottom: '20px', border: '1px solid #f0f0f0',
      }}>
        {renderQuestion()}
      </div>
      {!submitted && (
        <button
          onClick={handleSubmit}
          disabled={answers.some(a => !a.trim())}
          style={{
            padding: '12px 32px', borderRadius: '10px', border: 'none',
            background: answers.some(a => !a.trim()) ? '#d9d9d9' : 'linear-gradient(135deg, #1677ff, #4096ff)',
            color: answers.some(a => !a.trim()) ? '#999' : '#fff',
            fontSize: '15px', fontWeight: 600,
            cursor: answers.some(a => !a.trim()) ? 'not-allowed' : 'pointer',
            boxShadow: answers.some(a => !a.trim()) ? 'none' : '0 4px 12px rgba(22,119,255,0.3)',
            transition: 'all 0.2s',
          }}
        >
          确认答案
        </button>
      )}
      {submitted && !isCorrect && (
        <div style={{ marginTop: '12px', padding: '12px 16px', background: '#fffbe6', border: '1px solid #ffe58f', borderRadius: '8px' }}>
          <div style={{ fontSize: '13px', color: '#d48806', fontWeight: 600 }}>💡 正确答案：</div>
          <div style={{ fontSize: '14px', color: '#555', marginTop: '4px' }}>
            {blanks.map((b, i) => <span key={i}>{i > 0 && '；'}{b.answer}</span>)}
          </div>
        </div>
      )}
    </div>
  );
}

// ── Image Hotspot Question (Click on correct area) ──
function ImageHotspotQuestion({ question, answered, onAnswer }) {
  const [feedback, setFeedback] = useState(null);
  const [showCorrect, setShowCorrect] = useState(false);
  const [attempts, setAttempts] = useState(0);
  const [wrongMarks, setWrongMarks] = useState([]);
  const imgRef = useRef(null);
  const imgElRef = useRef(null);
  const submittedRef = useRef(false);

  const hotspots = question.interactive_data?.hotspots || [];
  const imageUrl = question.interactive_data?.image_url || question.image_url;
  const tolerance = question.interactive_data?.tolerance || 25;

  useEffect(() => {
    if (answered) {
      setShowCorrect(true);
    }
  }, [answered]);

  useEffect(() => {
    return () => { submittedRef.current = false; };
  }, []);

  const getDistanceHint = (dist) => {
    if (dist <= tolerance) return { hit: true, msg: '' };
    if (dist <= tolerance * 1.8) return { hit: false, msg: '🔥 很近了！就在附近', color: '#fa8c16' };
    if (dist <= tolerance * 3) return { hint: false, msg: '🌡️ 有点接近，再找找', color: '#faad14' };
    return { hit: false, msg: '❄️ 还差得远呢，看题目提示', color: '#ff4d4f' };
  };

  const handleImageClick = (e) => {
    if (showCorrect || answered || submittedRef.current) return;
    // 使用img元素而非容器div计算坐标，避免border导致偏移
    const rect = imgElRef.current ? imgElRef.current.getBoundingClientRect() : imgRef.current.getBoundingClientRect();
    const clickX = ((e.clientX - rect.left) / rect.width) * 100;
    const clickY = ((e.clientY - rect.top) / rect.height) * 100;

    const newAttempts = attempts + 1;
    setAttempts(newAttempts);

    let minDist = Infinity;
    let hit = false;
    let matchedHint = '';
    for (const h of hotspots) {
      const distance = Math.sqrt(Math.pow(clickX - h.x, 2) + Math.pow(clickY - h.y, 2));
      if (distance < minDist) minDist = distance;
      if (distance <= (h.radius || tolerance)) {
        hit = true;
        matchedHint = h.hint || '';
        break;
      }
    }

    if (hit) {
      submittedRef.current = true;
      setFeedback({ correct: true, message: '🎯 太棒了，答对了！' + (matchedHint ? ` ${matchedHint}` : ''), x: clickX, y: clickY });
      setShowCorrect(true);
      onAnswer(JSON.stringify({ x: clickX, y: clickY }), true);
    } else {
      const hint = getDistanceHint(minDist);
      setWrongMarks(prev => [...prev, { x: clickX, y: clickY }]);
      setFeedback({ correct: false, message: hint.msg, x: clickX, y: clickY, color: hint.color });
      setTimeout(() => setFeedback(null), 1800);
    }
  };

  return (
    <div>
      <div style={{
        padding: '12px 16px', marginBottom: '16px', borderRadius: '10px',
        background: 'linear-gradient(135deg, #f6ffed, #f0fff4)', border: '1px solid #b7eb8f',
        fontSize: '14px', color: '#389e0d', lineHeight: '1.6'
      }}>
        🎯 <strong>图片实操题</strong>：{question.question}
      </div>
      <div style={{ color: '#999', fontSize: '13px', marginBottom: '12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span>💡 在图片上点击你认为正确的位置</span>
        {attempts > 0 && !showCorrect && (
          <span style={{ color: attempts >= 5 ? '#ff4d4f' : '#fa8c16', fontWeight: 500 }}>
            {attempts >= 5 ? '💪 别着急，仔细观察题目描述' : `已尝试 ${attempts} 次`}
          </span>
        )}
      </div>
      <div style={{ textAlign: 'center' }}>
      <div
        ref={imgRef}
        onClick={handleImageClick}
        style={{
          position: 'relative',
          border: showCorrect ? '3px solid #52c41a' : '3px solid #52c41a',
          borderRadius: '12px',
          overflow: 'hidden',
          cursor: showCorrect ? 'default' : 'crosshair',
          background: '#f5f5f5',
          maxWidth: '100%',
          display: 'inline-block',
          boxShadow: showCorrect ? '0 4px 16px rgba(82,196,26,0.3)' : '0 4px 12px rgba(82,196,26,0.1)',
          transition: 'box-shadow 0.3s',
          lineHeight: 0,
        }}
      >
        {imageUrl ? (
          <img ref={imgElRef} src={imageUrl} alt="题目图片" style={{ maxHeight: '420px', maxWidth: '100%', width: 'auto', height: 'auto', display: 'block', userSelect: 'none', pointerEvents: 'none' }} draggable={false} />
        ) : (
          <div style={{ padding: '80px 20px', textAlign: 'center', color: '#999' }}>
            <div style={{ fontSize: '48px', marginBottom: '8px' }}>🖼️</div>
            <div>示意图</div>
          </div>
        )}

        {wrongMarks.map((m, i) => (
          <div key={i} style={{
            position: 'absolute',
            left: `${m.x}%`, top: `${m.y}%`,
            transform: 'translate(-50%, -50%)',
            width: '20px', height: '20px',
            borderRadius: '50%',
            background: 'rgba(255,77,79,0.3)',
            border: '2px solid #ff4d4f',
            pointerEvents: 'none',
            zIndex: 3,
            opacity: 0.5,
          }} />
        ))}
        
        {showCorrect && hotspots.map((h, i) => (
          <div key={i} style={{
            position: 'absolute',
            left: `${h.x}%`,
            top: `${h.y}%`,
            width: `${(h.radius || tolerance) * 2}%`,
            height: `${(h.radius || tolerance) * 2}%`,
            transform: 'translate(-50%, -50%)',
            borderRadius: '50%',
            border: '4px solid #52c41a',
            background: 'rgba(82,196,26,0.2)',
            animation: 'tv-hotspotPulse 1.5s ease-out infinite',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            pointerEvents: 'none',
            zIndex: 5,
          }}>
            <span style={{ color: '#52c41a', fontSize: '20px', fontWeight: 'bold' }}>✓</span>
          </div>
        ))}

        {feedback && (
          <div style={{
            position: 'absolute',
            left: `${feedback.x}%`,
            top: `${feedback.y}%`,
            transform: 'translate(-50%, -50%)',
            width: feedback.correct ? '50px' : '36px',
            height: feedback.correct ? '50px' : '36px',
            borderRadius: '50%',
            background: feedback.correct ? 'rgba(82,196,26,0.3)' : `${feedback.color}33`,
            border: `4px solid ${feedback.correct ? '#52c41a' : feedback.color}`,
            animation: feedback.correct ? 'tv-glowGreen 0.6s ease-out' : 'tv-shake 0.5s ease-in-out',
            pointerEvents: 'none',
            zIndex: 10,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: feedback.correct ? '20px' : '16px',
            color: feedback.correct ? '#52c41a' : feedback.color,
            fontWeight: 'bold',
          }}>
            {feedback.correct ? '✓' : '✗'}
          </div>
        )}
      </div>
      </div>

      {feedback && !feedback.correct && (
        <div style={{
          marginTop: '12px',
          padding: '10px 16px',
          borderRadius: '10px',
          textAlign: 'center',
          fontWeight: 500,
          fontSize: '14px',
          background: '#fffbe6',
          color: feedback.color || '#d48806',
          border: `1px solid #ffe58f`,
          animation: 'tv-fadeInUp 0.3s ease-out',
        }}>
          {feedback.message}
        </div>
      )}

      {feedback && feedback.correct && (
        <div style={{
          marginTop: '12px',
          padding: '10px 16px',
          borderRadius: '10px',
          textAlign: 'center',
          fontWeight: 600,
          fontSize: '15px',
          background: '#f6ffed',
          color: '#52c41a',
          border: '1px solid #b7eb8f',
          animation: 'tv-fadeInUp 0.3s ease-out',
        }}>
          {feedback.message}
        </div>
      )}

      {showCorrect && question.explanation && (
        <div style={{ marginTop: '12px', padding: '12px 16px', background: '#e6f4ff', border: '1px solid #91caff', borderRadius: '8px' }}>
          <div style={{ fontSize: '13px', color: '#0958d9', lineHeight: '1.6' }}>💡 {question.explanation}</div>
        </div>
      )}
    </div>
  );
}

// ── Find Error Question (Spot the mistake in image) ──
function FindErrorQuestion({ question, answered, onAnswer }) {
  const [found, setFound] = useState([]);
  const [feedback, setFeedback] = useState(null);
  const [showResult, setShowResult] = useState(false);
  const imgRef = useRef(null);
  const errorSpots = question.interactive_data?.errorSpots || [];
  const imageUrl = question.interactive_data?.image_url;
  const tolerance = question.interactive_data?.tolerance || 15;

  useEffect(() => {
    if (answered) {
      setShowResult(true);
    }
  }, [answered]);

  const handleImageClick = (e) => {
    if (showResult || answered) return;
    const rect = imgRef.current.getBoundingClientRect();
    const clickX = ((e.clientX - rect.left) / rect.width) * 100;
    const clickY = ((e.clientY - rect.top) / rect.height) * 100;

    let hitIdx = -1;
    for (let i = 0; i < errorSpots.length; i++) {
      const spot = errorSpots[i];
      const dist = Math.sqrt(Math.pow(clickX - spot.x, 2) + Math.pow(clickY - spot.y, 2));
      if (dist <= (spot.radius || tolerance) && !found.includes(i)) {
        hitIdx = i;
        break;
      }
    }

    if (hitIdx >= 0) {
      const newFound = [...found, hitIdx];
      setFound(newFound);
      setFeedback({ idx: hitIdx, correct: true, x: errorSpots[hitIdx].x, y: errorSpots[hitIdx].y });
      
      if (newFound.length >= errorSpots.length) {
        setTimeout(() => {
          setShowResult(true);
          onAnswer(JSON.stringify(newFound), true);
        }, 800);
      }
      setTimeout(() => setFeedback(null), 1000);
    } else {
      setFeedback({ correct: false, x: clickX, y: clickY });
      setTimeout(() => setFeedback(null), 800);
    }
  };

  return (
    <div>
      <div style={{
        padding: '12px 16px', marginBottom: '16px', borderRadius: '10px',
        background: 'linear-gradient(135deg, #fffbe6, #fff7e6)', border: '1px solid #ffe58f',
        fontSize: '14px', color: '#d48806', lineHeight: '1.6'
      }}>
        🔍 <strong>图片找错题</strong>：{question.question}
      </div>
      <div style={{ marginBottom: '12px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ fontSize: '14px', color: '#666' }}>
          💡 在图片中点击找出错误位置
        </span>
        <span style={{
          padding: '4px 12px', borderRadius: '20px', fontWeight: 700, fontSize: '14px',
          background: found.length >= errorSpots.length ? '#f6ffed' : '#fff7e6',
          color: found.length >= errorSpots.length ? '#52c41a' : '#faad14',
          border: `1px solid ${found.length >= errorSpots.length ? '#b7eb8f' : '#ffe58f'}`,
        }}>
          {found.length} / {errorSpots.length} 处
        </span>
      </div>
      <div
        ref={imgRef}
        onClick={handleImageClick}
        style={{
          position: 'relative',
          border: '3px solid #faad14',
          borderRadius: '12px',
          overflow: 'hidden',
          cursor: showResult ? 'default' : 'crosshair',
          background: '#f5f5f5',
          boxShadow: '0 4px 12px rgba(250,173,20,0.15)',
        }}
      >
        {imageUrl ? (
          <img src={imageUrl} alt="找错题图片" style={{ width: '100%', display: 'block' }} />
        ) : (
          <div style={{ padding: '100px 20px', textAlign: 'center', color: '#999' }}>
            <div style={{ fontSize: '64px', marginBottom: '8px' }}>🔎</div>
            <div style={{ fontSize: '16px' }}>仔细观察，找出违规操作</div>
          </div>
        )}

        {found.map(idx => {
          const spot = errorSpots[idx];
          return (
            <div key={idx} style={{
              position: 'absolute',
              left: `${spot.x}%`, top: `${spot.y}%`,
              transform: 'translate(-50%, -50%)',
              width: `${(spot.radius || tolerance) * 2.5}%`,
              height: `${(spot.radius || tolerance) * 2.5}%`,
              borderRadius: '50%',
              border: '4px solid #ff4d4f',
              background: 'rgba(255,77,79,0.2)',
              animation: 'tv-glowRed 0.8s ease-out',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <span style={{ color: '#ff4d4f', fontSize: '24px', fontWeight: 'bold' }}>✗</span>
            </div>
          );
        })}

        {showResult && errorSpots.map((spot, idx) => {
          if (found.includes(idx)) return null;
          return (
            <div key={`miss-${idx}`} style={{
              position: 'absolute',
              left: `${spot.x}%`, top: `${spot.y}%`,
              transform: 'translate(-50%, -50%)',
              width: `${(spot.radius || tolerance) * 2}%`,
              height: `${(spot.radius || tolerance) * 2}%`,
              borderRadius: '50%',
              border: '3px dashed #ff4d4f',
              background: 'rgba(255,77,79,0.1)',
            }} />
          );
        })}

        {feedback && (
          <div style={{
            position: 'absolute',
            left: `${feedback.x}%`, top: `${feedback.y}%`,
            transform: 'translate(-50%, -50%)',
            width: '50px', height: '50px',
            borderRadius: '50%',
            background: feedback.correct ? 'rgba(82,196,26,0.3)' : 'rgba(255,77,79,0.25)',
            border: `4px solid ${feedback.correct ? '#52c41a' : '#ff4d4f'}`,
            pointerEvents: 'none', zIndex: 10,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: '20px',
          }}>
            {feedback.correct ? '✓' : '✗'}
          </div>
        )}
      </div>

      {showResult && found.length >= errorSpots.length && (
        <div style={{
          marginTop: '16px',
          padding: '16px',
          borderRadius: '10px',
          background: '#f6ffed',
          border: '1px solid #b7eb8f',
          animation: 'tv-fadeInUp 0.4s ease-out',
        }}>
          <div style={{ fontWeight: 600, color: '#52c41a', fontSize: '16px', marginBottom: '8px' }}>
            🎉 全部找到！
          </div>
          <div style={{ fontSize: '14px', color: '#555', lineHeight: '1.8' }}>
            {errorSpots.map((s, i) => (
              <div key={i} style={{ padding: '4px 0' }}>
                <span style={{ color: '#ff4d4f', fontWeight: 600 }}>问题 {i + 1}：</span>{s.description}
              </div>
            ))}
          </div>
          {question.explanation && (
            <div style={{ marginTop: '8px', paddingTop: '8px', borderTop: '1px solid #d9f7be', fontSize: '13px', color: '#389e0d' }}>
              💡 {question.explanation}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Sequence Identification - click in order ──
function SequenceQuestion({ question, answered, onAnswer }) {
  const [sequence, setSequence] = useState([]);
  const [submitted, setSubmitted] = useState(false);
  const [isCorrect, setIsCorrect] = useState(false);
  const [wrongClick, setWrongClick] = useState(null);
  const [attempts, setAttempts] = useState(0);
  const imgRef = useRef(null);
  const imgElRef = useRef(null);
  const submittedRef = useRef(false);
  const points = question.interactive_data?.points || [];
  const imageUrl = question.interactive_data?.image_url;
  const tolerance = question.interactive_data?.tolerance || 25;

  useEffect(() => {
    if (answered) {
      setSubmitted(true);
      const ans = typeof answered.answer === 'string' ? JSON.parse(answered.answer) : answered.answer;
      setIsCorrect(answered.isCorrect);
      if (Array.isArray(ans)) setSequence(ans);
    }
  }, [answered]);

  useEffect(() => {
    return () => { submittedRef.current = false; };
  }, []);

  useEffect(() => {
    if (wrongClick) {
      const t = setTimeout(() => setWrongClick(null), 1000);
      return () => clearTimeout(t);
    }
  }, [wrongClick]);

  const handleClick = (e) => {
    if (submitted || submittedRef.current) return;
    // 使用img元素而非容器div计算坐标，避免border导致偏移
    const rect = imgElRef.current ? imgElRef.current.getBoundingClientRect() : imgRef.current.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;

    const nextExpected = sequence.length;

    let hitIdx = -1;
    for (let i = 0; i < points.length; i++) {
      if (sequence.includes(i)) continue;
      const p = points[i];
      const dist = Math.sqrt(Math.pow(x - p.x, 2) + Math.pow(y - p.y, 2));
      if (dist <= tolerance) {
        hitIdx = i;
        break;
      }
    }

    if (hitIdx === nextExpected) {
      const newSeq = [...sequence, hitIdx];
      setSequence(newSeq);
      
      if (newSeq.length === points.length) {
        submittedRef.current = true;
        setIsCorrect(true);
        setSubmitted(true);
        onAnswer(JSON.stringify(newSeq), true);
      }
    } else if (hitIdx >= 0) {
      setAttempts(a => a + 1);
      setWrongClick({ x, y, msg: '⚠️ 顺序不对哦，这是第' + (hitIdx + 1) + '步，请先完成第' + (nextExpected + 1) + '步' });
      setTimeout(() => {
        setSequence([]);
        setWrongClick(null);
      }, 1500);
    } else {
      setWrongClick({ x, y, msg: '💡 这里不是操作位置，再仔细看题目描述' });
    }
  };

  const handleReset = () => {
    setSequence([]);
    setSubmitted(false);
    setIsCorrect(false);
    setWrongClick(null);
    submittedRef.current = false;
  };

  return (
    <div>
      <div style={{
        padding: '12px 16px', marginBottom: '16px', borderRadius: '10px',
        background: 'linear-gradient(135deg, #f9f0ff, #f5f0ff)', border: '1px solid #d3adf7',
        fontSize: '14px', color: '#531dab', lineHeight: '1.6'
      }}>
        📍 <strong>图片顺序题</strong>：{question.question}
      </div>
      <div style={{ marginBottom: '12px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ fontSize: '13px', color: '#888' }}>
          💡 根据题目描述，在图中按正确顺序依次点击对应位置
        </span>
        <span style={{
          padding: '4px 12px', borderRadius: '20px', fontWeight: 700, fontSize: '14px',
          background: sequence.length >= points.length ? '#f6ffed' : '#f9f0ff',
          color: sequence.length >= points.length ? '#52c41a' : '#722ed1',
          border: `1px solid ${sequence.length >= points.length ? '#b7eb8f' : '#d3adf7'}`,
        }}>
          {sequence.length} / {points.length} 步
        </span>
      </div>
      <div style={{ textAlign: 'center' }}>
      <div
        ref={imgRef}
        onClick={handleClick}
        style={{
          position: 'relative',
          border: submitted && isCorrect ? '3px solid #52c41a' : '3px solid #722ed1',
          borderRadius: '12px',
          overflow: 'hidden',
          cursor: submitted ? 'default' : 'pointer',
          background: '#f5f5f5',
          boxShadow: submitted && isCorrect ? '0 4px 16px rgba(82,196,26,0.25)' : '0 4px 12px rgba(114,46,209,0.15)',
          transition: 'all 0.3s',
          display: 'inline-block',
          maxWidth: '100%',
          lineHeight: 0,
        }}
      >
        {imageUrl ? (
          <img ref={imgElRef} src={imageUrl} alt="顺序题图片" style={{ maxHeight: '420px', maxWidth: '100%', width: 'auto', height: 'auto', display: 'block', userSelect: 'none', pointerEvents: 'none' }} draggable={false} />
        ) : (
          <div style={{ padding: '80px 20px', textAlign: 'center', color: '#999' }}>
            <div style={{ fontSize: '48px', marginBottom: '8px' }}>📍</div>
            <div>按顺序点击</div>
          </div>
        )}

        {points.map((p, i) => {
          const clickOrder = sequence.indexOf(i);
          const isClicked = clickOrder >= 0;
          const showAnswer = submitted;
          
          let bg = 'transparent';
          let border = 'none';
          let color = '#fff';
          let label = '';
          let glow = 'none';
          let size = 56;
          
          if (isClicked) {
            bg = '#52c41a';
            border = '4px solid #fff';
            color = '#fff';
            label = clickOrder + 1;
            glow = '0 0 0 4px rgba(82,196,26,0.5), 0 4px 12px rgba(0,0,0,0.3)';
            size = 56;
          } else if (showAnswer) {
            bg = isCorrect ? 'rgba(82,196,26,0.85)' : 'rgba(82,196,26,0.7)';
            border = '3px solid #fff';
            color = '#fff';
            label = i + 1;
            glow = '0 2px 8px rgba(0,0,0,0.25)';
            size = 50;
          }

          return (
            <div key={i} style={{
              position: 'absolute',
              left: `${p.x}%`, top: `${p.y}%`,
              transform: 'translate(-50%, -50%)',
              width: `${size}px`, height: `${size}px`,
              borderRadius: '50%',
              border,
              background: bg,
              display: label ? 'flex' : 'none',
              alignItems: 'center', justifyContent: 'center',
              fontWeight: 800, fontSize: '22px',
              color,
              transition: 'all 0.3s',
              zIndex: 5,
              pointerEvents: 'none',
              boxShadow: glow,
            }}>
              {label}
            </div>
          );
        })}

        {wrongClick && (
          <div style={{
            position: 'absolute',
            left: `${wrongClick.x}%`, top: `${wrongClick.y}%`,
            transform: 'translate(-50%, -50%)',
            width: '40px', height: '40px',
            borderRadius: '50%',
            background: 'rgba(255,77,79,0.2)',
            border: '3px solid #ff4d4f',
            pointerEvents: 'none', zIndex: 10,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: '18px', color: '#ff4d4f',
            animation: 'tv-shake 0.4s ease-in-out',
          }}>✗</div>
        )}
      </div>
      </div>

      {wrongClick && wrongClick.msg && (
        <div style={{
          marginTop: '12px', padding: '10px 16px', borderRadius: '10px',
          background: '#fffbe6', border: '1px solid #ffe58f',
          color: '#d48806', fontSize: '14px', textAlign: 'center',
          animation: 'tv-fadeInUp 0.3s ease-out',
        }}>
          {wrongClick.msg}
        </div>
      )}

      <div style={{ marginTop: '12px', display: 'flex', alignItems: 'center', gap: '12px' }}>
        {!submitted && sequence.length > 0 && (
          <button
            onClick={handleReset}
            style={{
              padding: '8px 16px', borderRadius: '8px',
              border: '1px solid #d9d9d9', background: '#fff', color: '#666',
              cursor: 'pointer', fontSize: '13px',
            }}
          >
            🔄 重新开始
          </button>
        )}
        {attempts > 0 && !submitted && (
          <span style={{ fontSize: '12px', color: '#999' }}>已失误 {attempts} 次，顺序错误会自动重置</span>
        )}
      </div>

      {submitted && isCorrect && (
        <div style={{
          marginTop: '16px', padding: '16px', borderRadius: '10px',
          background: '#f6ffed', border: '1px solid #b7eb8f',
          animation: 'tv-fadeInUp 0.4s ease-out',
        }}>
          <div style={{ fontWeight: 600, color: '#52c41a', fontSize: '16px', marginBottom: '8px' }}>
            🎉 顺序完全正确！
          </div>
          {question.explanation && (
            <div style={{ fontSize: '13px', color: '#555', lineHeight: '1.6' }}>
              💡 {question.explanation}
            </div>
          )}
        </div>
      )}

      {submitted && !isCorrect && (
        <div style={{
          marginTop: '16px', padding: '16px', borderRadius: '10px',
          background: '#fff2f0', border: '1px solid #ffccc7',
          animation: 'tv-fadeInUp 0.4s ease-out',
        }}>
          <div style={{ fontWeight: 600, color: '#ff4d4f', fontSize: '16px', marginBottom: '8px' }}>
            ❌ 顺序不正确，正确顺序已在图中标出
          </div>
          {question.explanation && (
            <div style={{ fontSize: '13px', color: '#555', lineHeight: '1.6' }}>
              💡 {question.explanation}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Exam Question Wrapper ──
function ExamQuestionView({ question, index, answered, onAnswer, onSkip, onNext, onPrev, canPrev, canNext, isLast }) {
  const [animKey, setAnimKey] = useState(0);
  const [showFeedback, setShowFeedback] = useState(false);
  const [feedbackCorrect, setFeedbackCorrect] = useState(false);

  const handleAnswer = useCallback((userAnswer, isCorrect) => {
    setShowFeedback(true);
    setFeedbackCorrect(isCorrect);
    onAnswer(userAnswer, isCorrect);
    setTimeout(() => setShowFeedback(false), 800);
  }, [onAnswer]);

  // Question type badge
  const typeLabels = {
    sort: { label: '排序题', icon: '🔄', color: '#722ed1' },
    scenario: { label: '情景题', icon: '🎭', color: '#eb2f96' },
    match: { label: '配对题', icon: '🔗', color: '#13c2c2' },
    single: { label: '单选题', icon: '📝', color: '#1677ff' },
    multiple: { label: '多选题', icon: '☑️', color: '#2f54eb' },
    judge: { label: '判断题', icon: '⚖️', color: '#fa8c16' },
    fill: { label: '填空题', icon: '✏️', color: '#13c2c2' },
    hotspot: { label: '实操题', icon: '🎯', color: '#52c41a' },
    findError: { label: '找错题', icon: '🔍', color: '#faad14' },
    sequence: { label: '顺序题', icon: '📍', color: '#722ed1' },
  };
  const typeInfo = typeLabels[question?.type] || typeLabels.single;

  const renderQuestion = () => {
    const qKey = question?.id || `q-${index}`;
    switch (question?.type) {
      case 'sort':
        return <SortQuestion key={qKey} question={question} answered={answered} onAnswer={handleAnswer} />;
      case 'scenario':
        return <ScenarioQuestion key={qKey} question={question} answered={answered} onAnswer={handleAnswer} />;
      case 'match':
        return <MatchQuestion key={qKey} question={question} answered={answered} onAnswer={handleAnswer} />;
      case 'multiple':
        return <MultiQuestion key={qKey} question={question} answered={answered} onAnswer={handleAnswer} />;
      case 'judge':
        return <JudgeQuestion key={qKey} question={question} answered={answered} onAnswer={handleAnswer} />;
      case 'fill':
        return <FillBlankQuestion key={qKey} question={question} answered={answered} onAnswer={handleAnswer} />;
      case 'hotspot':
        return <ImageHotspotQuestion key={qKey} question={question} answered={answered} onAnswer={handleAnswer} />;
      case 'findError':
        return <FindErrorQuestion key={qKey} question={question} answered={answered} onAnswer={handleAnswer} />;
      case 'sequence':
        return <SequenceQuestion key={qKey} question={question} answered={answered} onAnswer={handleAnswer} />;
      case 'single':
      default:
        return <SingleQuestion key={qKey} question={question} answered={answered} onAnswer={handleAnswer} />;
    }
  };

  return (
    <div key={animKey} style={{ animation: 'tv-slideLeft 0.4s ease-out' }}>
      {/* Feedback overlay */}
      {showFeedback && <AnswerFeedback isCorrect={feedbackCorrect} />}

      {/* Question Header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '20px', flexWrap: 'wrap' }}>
        <div style={{
          width: '44px', height: '44px', borderRadius: '12px',
          background: 'linear-gradient(135deg, #faad14, #ffc53d)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          color: '#fff', fontWeight: 700, fontSize: '18px', flexShrink: 0,
          boxShadow: '0 4px 12px rgba(250,173,20,0.3)',
        }}>
          {index + 1}
        </div>
        <div style={{ flex: 1 }}>
          <h2 style={{ margin: 0, fontSize: '18px', color: '#1a1a1a', fontWeight: 700, lineHeight: '1.4' }}>
            {question?.question}
          </h2>
        </div>
        <span style={{
          display: 'inline-flex', alignItems: 'center', gap: '4px',
          padding: '4px 12px', borderRadius: '20px',
          fontSize: '12px', fontWeight: 600,
          color: typeInfo.color, background: `${typeInfo.color}11`,
          border: `1px solid ${typeInfo.color}33`,
        }}>
          {typeInfo.icon} {typeInfo.label}
        </span>
        <DifficultyBadge difficulty={question?.difficulty} />
      </div>

      {/* Question Body */}
      {renderQuestion()}

      {/* Feedback message for single/judge */}
      {answered && (question?.type === 'single' || question?.type === 'judge') && (
        <div style={{
          marginTop: '20px',
          padding: '16px 20px',
          borderRadius: '10px',
          background: answered.isCorrect ? '#f6ffed' : '#fff2f0',
          border: `1px solid ${answered.isCorrect ? '#b7eb8f' : '#ffccc7'}`,
          animation: 'tv-fadeInUp 0.3s ease-out',
        }}>
          <div style={{ fontWeight: 600, color: answered.isCorrect ? '#52c41a' : '#ff4d4f', marginBottom: '4px' }}>
            {answered.isCorrect ? '✅ 回答正确！' : '❌ 回答错误'}
          </div>
          {!answered.isCorrect && (
            <div style={{ fontSize: '14px', color: '#666' }}>
              正确答案：{question.answer}
            </div>
          )}
          {question.explanation && (
            <div style={{ fontSize: '13px', color: '#888', marginTop: '6px' }}>
              💡 解析：{question.explanation}
            </div>
          )}
        </div>
      )}

      {/* Navigation */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '24px' }}>
        <div>
          {!answered && (
            <button
              onClick={onSkip}
              style={{
                padding: '8px 16px', borderRadius: '8px', border: '1px solid #d9d9d9',
                background: '#fff', color: '#888', cursor: 'pointer', fontSize: '14px',
                transition: 'all 0.2s',
              }}
            >
              跳过此题 →
            </button>
          )}
        </div>
        <div style={{ display: 'flex', gap: '12px' }}>
          {canPrev && (
            <button
              onClick={onPrev}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: '6px',
                padding: '10px 20px', borderRadius: '10px', border: '1px solid #d9d9d9',
                background: '#fff', color: '#555', cursor: 'pointer', fontSize: '14px',
                fontWeight: 500, transition: 'all 0.2s',
              }}
            >
              {Icons.prev} 上一题
            </button>
          )}
          {answered ? (
            <button
              onClick={onNext}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: '6px',
                padding: '10px 24px', borderRadius: '10px', border: 'none',
                background: 'linear-gradient(135deg, #1677ff, #4096ff)',
                color: '#fff', cursor: 'pointer', fontSize: '15px',
                fontWeight: 600, transition: 'all 0.2s',
                boxShadow: '0 4px 12px rgba(22,119,255,0.3)',
              }}
            >
              {isLast ? '提交试卷' : '下一题'} {Icons.next}
            </button>
          ) : (
            <button
              disabled
              style={{
                display: 'inline-flex', alignItems: 'center', gap: '6px',
                padding: '10px 24px', borderRadius: '10px', border: 'none',
                background: '#d9d9d9', color: '#999', cursor: 'not-allowed', fontSize: '15px',
                fontWeight: 500,
              }}
            >
              请选择答案
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Score Counter Animation ──
function AnimatedScore({ target }) {
  const [display, setDisplay] = useState(0);
  useEffect(() => {
    if (target === 0) { setDisplay(0); return; }
    const duration = 1500;
    const startTime = Date.now();
    const tick = () => {
      const elapsed = Date.now() - startTime;
      const progress = Math.min(elapsed / duration, 1);
      // Ease out cubic
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(target * eased));
      if (progress < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, [target]);
  return <span>{display}</span>;
}

// ── Result View ──
function ResultView({ score, correctCount, totalItems, mode, examSettings, examQuestions, answered, onRestart, onComplete }) {
  const isPass = score >= (examSettings.pass_score || 60);
  const [showDetails, setShowDetails] = useState(false);

  if (mode === 'study') {
    return (
      <div style={{ textAlign: 'center', animation: 'tv-fadeInUp 0.6s ease-out' }}>
        <div style={{ marginBottom: '16px', animation: 'tv-scaleIn 0.6s cubic-bezier(0.34,1.56,0.64,1)' }}>
          {Icons.trophy}
        </div>
        <div style={{ fontSize: '80px', fontWeight: 800, background: 'linear-gradient(135deg, #52c41a, #73d13d)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', lineHeight: 1, marginBottom: '8px' }}>
          ✓
        </div>
        <div style={{ fontSize: '24px', fontWeight: 600, color: '#52c41a', marginBottom: '16px' }}>
          🎉 学习完成！
        </div>
        <div style={{ color: '#888', fontSize: '15px', marginBottom: '32px' }}>
          恭喜你完成了全部 {totalItems} 个工站的学习
        </div>
        <div style={{ display: 'flex', gap: '16px', justifyContent: 'center' }}>
          <button onClick={onComplete} style={{ padding: '12px 28px', borderRadius: '8px', border: '1px solid #d9d9d9', background: '#fff', color: '#555', cursor: 'pointer', fontSize: '14px', transition: 'all 0.2s', fontWeight: 500 }}>
            返回课程列表
          </button>
          <button onClick={onRestart} style={{ padding: '12px 28px', borderRadius: '8px', border: 'none', background: 'linear-gradient(135deg, #1890ff, #40a9ff)', color: '#fff', cursor: 'pointer', fontSize: '14px', transition: 'all 0.2s', fontWeight: 500, boxShadow: '0 4px 12px rgba(24,144,255,0.3)' }}>
            重新学习
          </button>
        </div>
      </div>
    );
  }

  const starCount = score >= 90 ? 3 : score >= 70 ? 2 : score >= 50 ? 1 : 0;

  return (
    <div style={{ textAlign: 'center', animation: 'tv-fadeInUp 0.6s ease-out' }}>
      {/* Trophy */}
      <div style={{ marginBottom: '16px', animation: 'tv-scaleIn 0.6s cubic-bezier(0.34,1.56,0.64,1)' }}>
        {Icons.trophy}
      </div>

      {/* Stars */}
      <div style={{ display: 'flex', justifyContent: 'center', gap: '4px', marginBottom: '16px' }}>
        {[1, 2, 3].map(i => (
          <div key={i} style={{
            animation: i <= starCount ? `tv-scaleIn 0.4s cubic-bezier(0.34,1.56,0.64,1) ${0.3 + i * 0.15}s both` : 'none',
            opacity: i <= starCount ? 1 : 0.2,
            filter: i <= starCount ? 'none' : 'grayscale(1)',
          }}>
            {Icons.star}
          </div>
        ))}
      </div>

      {/* Score */}
      <div style={{
        fontSize: '80px', fontWeight: 800,
        background: isPass
          ? 'linear-gradient(135deg, #52c41a, #73d13d)'
          : 'linear-gradient(135deg, #ff4d4f, #ff7875)',
        WebkitBackgroundClip: 'text',
        WebkitTextFillColor: 'transparent',
        lineHeight: 1,
        marginBottom: '8px',
      }}>
        <AnimatedScore target={score} />
      </div>
      <div style={{ fontSize: '16px', color: '#999', marginBottom: '4px' }}>分</div>

      {/* Pass/Fail Label */}
      <div style={{
        fontSize: '20px', fontWeight: 600,
        color: isPass ? '#52c41a' : '#ff4d4f',
        marginBottom: '8px',
      }}>
        {mode === 'exam'
          ? (isPass ? '🎉 考试通过！' : '💪 未通过，继续加油')
          : (score >= 80 ? '🎉 优秀！' : score >= 60 ? '👍 合格' : '💪 继续加油')
        }
      </div>

      <div style={{ color: '#888', fontSize: '15px', marginBottom: '24px' }}>
        共 {totalItems} {mode === 'exam' ? '题' : '步'}，答对 {correctCount} {mode === 'exam' ? '题' : '步'}
        {mode === 'exam' && <span style={{ marginLeft: '12px' }}>及格线：{examSettings.pass_score || 60}分</span>}
      </div>

      {/* Detail Toggle */}
      {mode === 'exam' && examQuestions.length > 0 && (
        <div style={{ marginBottom: '20px' }}>
          <button
            onClick={() => setShowDetails(!showDetails)}
            style={{
              padding: '8px 20px', borderRadius: '8px',
              border: '1px solid #d9d9d9', background: '#fff',
              color: '#555', cursor: 'pointer', fontSize: '14px',
              transition: 'all 0.2s',
            }}
          >
            {showDetails ? '收起答题详情 ▲' : '查看答题详情 ▼'}
          </button>
        </div>
      )}

      {/* Detail List */}
      {showDetails && mode === 'exam' && examQuestions.length > 0 && (
        <div style={{
          textAlign: 'left', maxWidth: '560px', margin: '0 auto 24px',
          maxHeight: '400px', overflowY: 'auto', padding: '20px',
          background: '#fafafa', borderRadius: '14px',
          border: '1px solid #f0f0f0',
          animation: 'tv-fadeInUp 0.3s ease-out',
        }}>
          {examQuestions.map((q, i) => {
            const a = answered[i];
            const typeLabels = {
              sort: '🔄 排序题',
              scenario: '🎭 情景题',
              match: '🔗 配对题',
              single: '📝 单选题',
              multiple: '☑️ 多选题',
              judge: '⚖️ 判断题',
              fill: '✏️ 填空题',
              hotspot: '🎯 实操题',
              findError: '🔍 找错题',
              sequence: '📍 顺序题',
            };
            return (
              <div key={i} style={{
                marginBottom: '16px', paddingBottom: '16px',
                borderBottom: '1px solid #f0f0f0',
                animation: `tv-fadeInUp 0.3s ease-out ${i * 0.05}s both`,
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                  <span style={{
                    width: '24px', height: '24px', borderRadius: '6px',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    background: a?.isCorrect ? '#52c41a' : '#ff4d4f',
                    color: '#fff', fontSize: '13px', fontWeight: 700, flexShrink: 0,
                  }}>
                    {a?.isCorrect ? '✓' : '✗'}
                  </span>
                  <span style={{ fontWeight: 600, fontSize: '14px', color: '#333', flex: 1 }}>
                    {i + 1}. {q.question}
                  </span>
                  <span style={{ fontSize: '12px', color: '#999' }}>
                    {typeLabels[q.type] || '📝 单选题'}
                  </span>
                </div>

                {/* Type-specific review */}
                {q.type === 'sort' && a && (
                  <div style={{ marginLeft: '32px', fontSize: '13px' }}>
                    <div style={{ color: '#888', marginBottom: '4px' }}>你的排列：{(a.answer || '').split(',').map(idx => q.options[Number(idx)]).join(' → ')}</div>
                    <div style={{ color: '#52c41a' }}>正确排列：{parseAnswer(q.answer).split(',').map(idx => q.options[Number(idx)]).join(' → ')}</div>
                  </div>
                )}
                {q.type === 'match' && a && (
                  <div style={{ marginLeft: '32px', fontSize: '13px' }}>
                    <div style={{ color: '#52c41a' }}>
                      正确配对：{parseAnswer(q.answer).split(',').map(p => {
                        const [l, r] = p.split('-').map(Number);
                        return `${q.interactive_data?.leftItems?.[l] || l} ⟷ ${q.interactive_data?.rightItems?.[r] || r}`;
                      }).join('；')}
                    </div>
                  </div>
                )}
                {q.type === 'scenario' && a && (
                  <div style={{ marginLeft: '32px', fontSize: '13px' }}>
                    <div style={{ color: '#888' }}>你的选择：{q.options?.[a.answer?.charCodeAt(0) - 65] || a.answer}</div>
                    {q.interactive_data?.consequences?.[a.answer] && (
                      <div style={{ color: a.isCorrect ? '#52c41a' : '#ff4d4f', marginTop: '2px' }}>
                        后果：{q.interactive_data.consequences[a.answer]}
                      </div>
                    )}
                  </div>
                )}
                {(q.type === 'single' || !q.type) && a && (
                  <div style={{ marginLeft: '32px', fontSize: '13px' }}>
                    <span style={{ color: '#888' }}>你的答案：{a.answer}</span>
                    {!a.isCorrect && <span style={{ color: '#52c41a', marginLeft: '12px' }}>正确答案：{q.answer}</span>}
                  </div>
                )}
                {q.type === 'judge' && a && (
                  <div style={{ marginLeft: '32px', fontSize: '13px' }}>
                    <span style={{ color: '#888' }}>你的答案：{a.answer === 'true' ? '正确' : '错误'}</span>
                    {!a.isCorrect && <span style={{ color: '#52c41a', marginLeft: '12px' }}>正确答案：{q.answer === 'true' || q.answer === 'A' ? '正确' : '错误'}</span>}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Action Buttons */}
      <div style={{ display: 'flex', gap: '12px', justifyContent: 'center' }}>
        <button
          onClick={onComplete}
          style={{
            padding: '10px 24px', borderRadius: '10px', border: '1px solid #d9d9d9',
            background: '#fff', color: '#555', cursor: 'pointer', fontSize: '15px',
            fontWeight: 500, transition: 'all 0.2s',
          }}
        >
          返回课程列表
        </button>
        <button
          onClick={onRestart}
          style={{
            padding: '10px 24px', borderRadius: '10px', border: 'none',
            background: 'linear-gradient(135deg, #1677ff, #4096ff)',
            color: '#fff', cursor: 'pointer', fontSize: '15px',
            fontWeight: 600, transition: 'all 0.2s',
            boxShadow: '0 4px 12px rgba(22,119,255,0.3)',
          }}
        >
          重新{mode === 'exam' ? '考试' : '学习'}
        </button>
      </div>
    </div>
  );
}

// ── Main Component ──
function TrainView({ sop, mode = 'study', onComplete, onExit }) {
  // Data state
  const [sopDetail, setSopDetail] = useState(null);
  const [examQuestions, setExamQuestions] = useState([]);
  const [examSettings, setExamSettings] = useState({ question_count: 10, pass_score: 80 });

  // PDF state
  const [pdfDoc, setPdfDoc] = useState(null);
  const [pdfLoading, setPdfLoading] = useState(false);
  const pdfCanvasRef = useRef(null);

  // Session state
  const [currentIndex, setCurrentIndex] = useState(0);
  const [sessionId, setSessionId] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const [clickPosition, setClickPosition] = useState(null);
  const [completed, setCompleted] = useState(false);
  const [score, setScore] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [attempts, setAttempts] = useState({});
  const [userName, setUserName] = useState('');
  const [showNameInput, setShowNameInput] = useState(true);
  const [answered, setAnswered] = useState({});

  const currentIndexRef = useRef(0);
  const sessionIdRef = useRef(null);
  const currentQuestionRef = useRef(null);
  useEffect(() => { currentIndexRef.current = currentIndex; }, [currentIndex]);
  useEffect(() => { sessionIdRef.current = sessionId; }, [sessionId]);

  // Timer
  const [startTime, setStartTime] = useState(null);

  // Inject animations on mount
  useEffect(() => { injectAnimations(); }, []);

  // Load PDF document
  useEffect(() => {
    if (mode !== 'study' || !sopDetail?.steps?.[0]?.pdf_url) return;
    let cancelled = false;
    const loadPdf = async () => {
      try {
        const lib = await loadPdfjsLib();
        if (cancelled) return;
        const url = sopDetail.steps[0].pdf_url;
        const loadingTask = lib.getDocument(url);
        const doc = await loadingTask.promise;
        if (!cancelled) setPdfDoc(doc);
      } catch (err) {
        console.error('加载PDF失败:', err);
      }
    };
    loadPdf();
    return () => { cancelled = true; };
  }, [mode, sopDetail]);

  // Derived values - MUST be defined BEFORE any useEffect that uses them
  const totalItems = mode === 'exam'
    ? examQuestions.length
    : (sopDetail?.steps?.length || 0);
  const currentQuestion = mode === 'exam' ? examQuestions[currentIndex] : null;
  useEffect(() => { currentQuestionRef.current = currentQuestion; }, [currentQuestion]);
  const currentStep = mode === 'study' ? sopDetail?.steps?.[currentIndex] : null;

  // Scroll to top when question changes
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [currentIndex]);

  // Render PDF page when step changes
  useEffect(() => {
    if (mode !== 'study' || !pdfDoc || !currentStep?.pdf_page || !pdfCanvasRef.current) return;
    let cancelled = false;
    const renderPage = async () => {
      setPdfLoading(true);
      try {
        const page = await pdfDoc.getPage(currentStep.pdf_page);
        if (cancelled) return;
        const canvas = pdfCanvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        const viewport = page.getViewport({ scale: 1.5 });
        const dpr = window.devicePixelRatio || 1;
        canvas.width = viewport.width * dpr;
        canvas.height = viewport.height * dpr;
        canvas.style.width = '100%';
        canvas.style.height = 'auto';
        ctx.scale(dpr, dpr);
        await page.render({
          canvasContext: ctx,
          viewport: viewport,
        }).promise;
      } catch (err) {
        console.error('渲染PDF页面失败:', err);
      } finally {
        if (!cancelled) setPdfLoading(false);
      }
    };
    renderPage();
    return () => { cancelled = true; };
  }, [mode, pdfDoc, currentStep, currentIndex]);

  // Fetch data
  useEffect(() => {
    fetchSopDetail();
    fetchExamSettings();
  }, [sop.id]);

  const fetchSopDetail = async () => {
    try {
      if (USE_MOCK) {
        const data = await mockApi.getSopDetail();
        setSopDetail(data);
      } else {
        const res = await fetch(`${API_BASE}/sops/${sop.id}`);
        const data = await res.json();
        setSopDetail(data);
      }
    } catch (err) {
      console.error('获取SOP详情失败:', err);
    }
  };

  const fetchExamSettings = async () => {
    try {
      if (USE_MOCK) {
        const data = await mockApi.getExamSettings();
        setExamSettings(data);
      } else {
        const res = await fetch(`${API_BASE}/sops/${sop.id}/exam-settings`);
        const data = await res.json();
        setExamSettings(data);
      }
    } catch (err) {
      console.error('获取考试设置失败:', err);
    }
  };

  // Start training
  const handleStart = async () => {
    if (!userName.trim()) {
      alert('请输入您的姓名');
      return;
    }
    try {
      setAnswered({});
      setCorrectCount(0);
      setCurrentIndex(0);
      setCompleted(false);
      setScore(0);
      setFeedback(null);
      if (mode === 'exam') {
        const count = examSettings.question_count || 5;
        let questions;
        if (USE_MOCK) {
          questions = await mockApi.getExamQuestions(count);
        } else {
          const res = await fetch(`${API_BASE}/sops/${sop.id}/exam/questions?count=${count}`);
          questions = await res.json();
        }

        if (questions.length === 0) {
          alert('题库为空，请联系管理员添加题目');
          return;
        }

        setExamQuestions(questions);

        if (USE_MOCK) {
          const sessionData = await mockApi.createSession();
          setSessionId(sessionData.id);
        } else {
          const sessionRes = await fetch(`${API_BASE}/sessions`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              sop_id: sop.id,
              user_name: userName,
              total_questions: questions.length,
              mode: 'exam'
            })
          });
          const sessionData = await sessionRes.json();
          setSessionId(sessionData.id);
        }
      } else {
        if (USE_MOCK) {
          const data = await mockApi.createSession();
          setSessionId(data.id);
        } else {
          const res = await fetch(`${API_BASE}/sessions`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              sop_id: sop.id,
              user_name: userName,
              total_steps: sopDetail?.steps?.length || 0,
              mode: 'study'
            })
          });
          const data = await res.json();
          setSessionId(data.id);
        }
      }
      setShowNameInput(false);
      setStartTime(Date.now());
    } catch (err) {
      alert('创建培训会话失败');
    }
  };

  // Study mode: image hotspot click
  const handleImageClick = async (e) => {
    if (!currentStep?.has_hotspot || feedback?.type === 'correct') return;

    const rect = e.currentTarget.getBoundingClientRect();
    const clickX = ((e.clientX - rect.left) / rect.width) * 100;
    const clickY = ((e.clientY - rect.top) / rect.height) * 100;

    setClickPosition({ x: e.clientX - rect.left, y: e.clientY - rect.top });

    const hotspots = currentStep.hotspots || [];
    let isCorrect = false;
    let matchedHint = '';

    for (const h of hotspots) {
      const distance = Math.sqrt(Math.pow(clickX - h.x, 2) + Math.pow(clickY - h.y, 2));
      const radiusPercent = (h.radius / 300) * 100;
      if (distance <= radiusPercent * 1.5) {
        isCorrect = true;
        matchedHint = h.hint;
        break;
      }
    }

    const stepAttempts = (attempts[currentStep.id] || 0) + 1;
    setAttempts({ ...attempts, [currentStep.id]: stepAttempts });

    if (isCorrect) {
      setFeedback({ type: 'correct', message: '✅ 回答正确！' + (matchedHint ? ` ${matchedHint}` : '') });
      setCorrectCount(prev => prev + 1);

      if (sessionId && !USE_MOCK) {
        await fetch(`${API_BASE}/responses`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            session_id: sessionId,
            step_id: currentStep.id,
            is_correct: true,
            attempts: stepAttempts
          })
        });
      }
    } else {
      setFeedback({
        type: 'wrong',
        message: '❌ 位置不对，请再仔细查看说明后重试。',
        hint: currentStep.hotspots?.[0]?.hint
      });

      if (sessionId && !USE_MOCK) {
        await fetch(`${API_BASE}/responses`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            session_id: sessionId,
            step_id: currentStep.id,
            is_correct: false,
            attempts: stepAttempts
          })
        });
      }
    }

    setTimeout(() => setClickPosition(null), 1000);
  };

  // Exam mode: answer question
  const handleExamAnswer = useCallback((userAnswer, isCorrect) => {
    setAnswered(prev => ({ ...prev, [currentIndexRef.current]: { answer: userAnswer, isCorrect } }));

    if (isCorrect) {
      setCorrectCount(prev => prev + 1);
    }

    const sid = sessionIdRef.current;
    const qid = currentQuestionRef.current?.id;
    if (sid && qid && !USE_MOCK) {
      fetch(`${API_BASE}/responses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          session_id: sid,
          question_id: qid,
          user_answer: userAnswer,
          is_correct: isCorrect,
          attempts: 1
        })
      }).catch(err => {
        console.error('提交答案失败:', err);
      });
    }
  }, []);

  // Navigation
  const handleNext = () => {
    setFeedback(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (currentIndex < totalItems - 1) {
      setCurrentIndex(currentIndex + 1);
    } else {
      finishTraining();
    }
  };

  const handlePrev = () => {
    setFeedback(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (currentIndex > 0) {
      setCurrentIndex(currentIndex - 1);
    }
  };

  const handleSkip = () => {
    setFeedback(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (currentIndex < totalItems - 1) {
      setCurrentIndex(currentIndex + 1);
    } else {
      finishTraining();
    }
  };

  const finishTraining = async () => {
    // Count correct from answered
    let finalCorrect = 0;
    if (mode === 'exam') {
      Object.values(answered).forEach(a => { if (a.isCorrect) finalCorrect++; });
    } else {
      finalCorrect = correctCount;
    }
    const finalScore = totalItems > 0 ? Math.round((finalCorrect / totalItems) * 100) : 0;
    setScore(finalScore);
    setCorrectCount(finalCorrect);
    setCompleted(true);

    if (sessionId && !USE_MOCK) {
      const updateData = { score: finalScore };
      if (mode === 'exam') {
        updateData.correct_count = finalCorrect;
      } else {
        updateData.correct_steps = finalCorrect;
      }
      await fetch(`${API_BASE}/sessions/${sessionId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updateData)
      });
    }
  };

  const handleRestart = () => {
    setCurrentIndex(0);
    setCompleted(false);
    setScore(0);
    setCorrectCount(0);
    setFeedback(null);
    setAttempts({});
    setShowNameInput(true);
    setSessionId(null);
    setAnswered({});
    setExamQuestions([]);
    setStartTime(null);
  };

  // ── Loading State ──
  if (!sopDetail) {
    return (
      <div style={{
        maxWidth: '800px', margin: '0 auto', padding: '40px',
        display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
        minHeight: '300px',
      }}>
        <div style={{
          width: '40px', height: '40px', borderRadius: '50%',
          border: '3px solid #e8e8e8', borderTopColor: '#1677ff',
          animation: 'tv-spin 0.8s linear infinite',
          marginBottom: '16px',
        }} />
        <div style={{ color: '#999', fontSize: '15px' }}>加载中...</div>
      </div>
    );
  }

  // ── Name Input Screen ──
  if (showNameInput) {
    return (
      <div style={{
        maxWidth: '800px', margin: '0 auto',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        minHeight: '70vh',
      }}>
        <div style={{
          background: '#fff',
          borderRadius: '20px',
          padding: '48px 40px',
          boxShadow: '0 8px 32px rgba(0,0,0,0.08)',
          textAlign: 'center',
          width: '100%',
          maxWidth: '440px',
          animation: 'tv-fadeInUp 0.5s ease-out',
        }}>
          {/* Mode Icon */}
          <div style={{
            width: '72px', height: '72px', borderRadius: '20px',
            background: mode === 'exam'
              ? 'linear-gradient(135deg, #faad14, #ffc53d)'
              : 'linear-gradient(135deg, #1677ff, #4096ff)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: '36px', margin: '0 auto 20px',
            boxShadow: mode === 'exam'
              ? '0 8px 24px rgba(250,173,20,0.3)'
              : '0 8px 24px rgba(22,119,255,0.3)',
          }}>
            {mode === 'exam' ? '📝' : '📚'}
          </div>

          <h2 style={{ fontSize: '22px', fontWeight: 700, color: '#1a1a1a', marginBottom: '6px' }}>
            {sopDetail.title}
          </h2>
          <div style={{ color: '#999', fontSize: '14px', marginBottom: '8px' }}>
            {mode === 'exam' ? '考试模式' : '学习模式'}
            {sopDetail.document_no && ` | ${sopDetail.document_no}`}
            {sopDetail.version && ` | 版本${sopDetail.version}`}
          </div>
          <p style={{ color: '#888', fontSize: '14px', marginBottom: '28px', lineHeight: '1.6' }}>
            {sopDetail.description}
          </p>

          <div style={{ maxWidth: '280px', margin: '0 auto' }}>
            <div style={{ marginBottom: '20px', textAlign: 'left' }}>
              <label style={{ display: 'block', marginBottom: '6px', fontWeight: 500, color: '#555', fontSize: '14px' }}>
                请输入您的姓名
              </label>
              <input
                value={userName}
                onChange={e => setUserName(e.target.value)}
                placeholder="例如：张三"
                onKeyPress={e => e.key === 'Enter' && handleStart()}
                style={{
                  width: '100%', padding: '10px 14px', border: '2px solid #e8e8e8',
                  borderRadius: '10px', fontSize: '15px', outline: 'none',
                  transition: 'border-color 0.2s',
                }}
                onFocus={e => e.target.style.borderColor = '#1677ff'}
                onBlur={e => e.target.style.borderColor = '#e8e8e8'}
              />
            </div>

            <div style={{ display: 'flex', gap: '12px', justifyContent: 'center' }}>
              <button
                onClick={onExit}
                style={{
                  padding: '10px 20px', borderRadius: '10px', border: '1px solid #d9d9d9',
                  background: '#fff', color: '#555', cursor: 'pointer', fontSize: '14px',
                  fontWeight: 500, transition: 'all 0.2s',
                }}
              >
                返回
              </button>
              <button
                onClick={handleStart}
                style={{
                  padding: '10px 24px', borderRadius: '10px', border: 'none',
                  background: mode === 'exam'
                    ? 'linear-gradient(135deg, #faad14, #ffc53d)'
                    : 'linear-gradient(135deg, #1677ff, #4096ff)',
                  color: '#fff', cursor: 'pointer', fontSize: '15px',
                  fontWeight: 600, transition: 'all 0.2s',
                  boxShadow: mode === 'exam'
                    ? '0 4px 12px rgba(250,173,20,0.3)'
                    : '0 4px 12px rgba(22,119,255,0.3)',
                }}
              >
                {mode === 'exam' ? '🚀 开始考试' : '📖 开始学习'}
              </button>
            </div>
          </div>

          <div style={{ marginTop: '24px', color: '#bbb', fontSize: '13px' }}>
            {mode === 'exam' ? (
              <div style={{ display: 'flex', justifyContent: 'center', gap: '16px', flexWrap: 'wrap' }}>
                <span>📋 随机抽题</span>
                <span>🎯 80分及格</span>
                <span>⏱️ 不限时间</span>
              </div>
            ) : (
              <span>📖 共 {sopDetail.steps?.length || 0} 个步骤，{(sopDetail.steps || []).filter(s => s.has_hotspot).length} 个考核点</span>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ── Completed Screen ──
  if (completed) {
    return (
      <div style={{
        maxWidth: '800px', margin: '0 auto',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        minHeight: '70vh',
      }}>
        <div style={{
          background: '#fff',
          borderRadius: '20px',
          padding: '48px 40px',
          boxShadow: '0 8px 32px rgba(0,0,0,0.08)',
          width: '100%',
          maxWidth: '600px',
        }}>
          <ResultView
            score={score}
            correctCount={correctCount}
            totalItems={totalItems}
            mode={mode}
            examSettings={examSettings}
            examQuestions={examQuestions}
            answered={answered}
            onRestart={handleRestart}
            onComplete={onComplete}
          />
        </div>
      </div>
    );
  }

  // ── Main Training View ──
  return (
    <div style={{ maxWidth: '800px', margin: '0 auto' }}>
      {/* Top Bar */}
      <div style={{
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        marginBottom: '12px', padding: '0 4px',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <span style={{ fontSize: '14px', color: '#666', fontWeight: 500 }}>
            👤 {userName}
          </span>
          <span style={{ fontSize: '14px', color: '#888' }}>
            {mode === 'exam' ? '题目' : '步骤'} {currentIndex + 1} / {totalItems}
          </span>
          {mode === 'exam' && (
            <span style={{ fontSize: '14px', color: '#52c41a', fontWeight: 600 }}>
              ✓ {correctCount}
            </span>
          )}
          {startTime && <Timer startTime={startTime} />}
        </div>
        <button
          onClick={onExit}
          style={{
            display: 'inline-flex', alignItems: 'center', gap: '4px',
            padding: '6px 14px', borderRadius: '8px', border: '1px solid #d9d9d9',
            background: '#fff', color: '#888', cursor: 'pointer', fontSize: '13px',
            transition: 'all 0.2s',
          }}
        >
          {Icons.exit} 退出
        </button>
      </div>

      {/* Progress Bar */}
      <ProgressBar
        current={mode === 'exam'
          ? Object.keys(answered).length
          : (feedback?.type === 'correct' || !currentStep?.has_hotspot ? currentIndex + 1 : currentIndex)
        }
        total={totalItems}
        color={mode === 'exam' ? '#faad14' : '#1677ff'}
      />

      {/* Content Area */}
      <div style={{
        background: '#fff',
        borderRadius: '16px',
        padding: '28px',
        boxShadow: '0 4px 16px rgba(0,0,0,0.06)',
        minHeight: '400px',
      }}>
        {mode === 'study' ? (
          <StudyStepView
            step={currentStep}
            index={currentIndex}
            total={totalItems}
            onPrev={handlePrev}
            onNext={handleNext}
            canPrev={currentIndex > 0}
            canNext={true}
            isLast={currentIndex >= totalItems - 1}
            feedback={feedback}
            onImageClick={handleImageClick}
            clickPosition={clickPosition}
            pdfCanvasRef={pdfCanvasRef}
            pdfLoading={pdfLoading}
          />
        ) : (
          <ExamQuestionView
            question={currentQuestion}
            index={currentIndex}
            answered={answered[currentIndex]}
            onAnswer={handleExamAnswer}
            onSkip={handleSkip}
            onNext={handleNext}
            onPrev={handlePrev}
            canPrev={currentIndex > 0}
            canNext={true}
            isLast={currentIndex >= totalItems - 1}
          />
        )}
      </div>
    </div>
  );
}

export default TrainView;
