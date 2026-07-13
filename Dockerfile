# ── Stage 1: 构建前端 ──
FROM node:20-slim AS frontend-builder
WORKDIR /app/client
COPY client/package*.json ./
RUN npm install
COPY client/ ./
RUN npm run build

# ── Stage 2: 服务端 ──
FROM node:20-slim
WORKDIR /app/server

# 复制 package.json 并安装依赖
# 使用 --ignore-scripts 跳过 canvas/sharp/sqlite3 原生编译
# server.js 已对 canvas 做可选加载，缺失不影响演示
COPY server/package*.json ./
RUN npm install --ignore-scripts

# 复制服务端代码及数据
COPY server/ ./

# 复制前端构建产物
COPY --from=frontend-builder /app/client/dist /app/client/dist

# Koyeb 默认使用 8080 端口
ENV PORT=8080
ENV HOST=0.0.0.0
EXPOSE 8080

CMD ["node", "server.js"]
