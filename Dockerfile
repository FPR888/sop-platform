# ── Stage 1: 构建前端 ──
FROM node:20-slim AS frontend-builder
WORKDIR /app/client
COPY client/package*.json ./
RUN npm install
COPY client/ ./
RUN npm run build

# ── Stage 2: 服务端 ──
FROM node:20-slim
WORKDIR /app

# 创建非 root 用户（HF Spaces 要求 uid=1000）
RUN useradd -m -u 1000 appuser

# 复制 package.json 并安装依赖
# 使用 --ignore-scripts 跳过 canvas/sharp/sqlite3 原生编译
# server.js 已对 canvas 做可选加载，缺失不影响演示
COPY server/package*.json ./server/
RUN cd server && npm install --ignore-scripts

# 复制服务端代码及数据
COPY server/ ./server/

# 复制前端构建产物
COPY --from=frontend-builder /app/client/dist ./client/dist

# 设置目录权限给非 root 用户
RUN chown -R appuser:appuser /app

USER appuser

# Hugging Face Spaces 默认使用 7860 端口
ENV PORT=7860
ENV HOST=0.0.0.0
EXPOSE 7860

WORKDIR /app/server
CMD ["node", "server.js"]
