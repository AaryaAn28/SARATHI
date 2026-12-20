FROM node:20-slim AS web-builder
WORKDIR /build/web
COPY web/package.json web/package-lock.json* ./
RUN npm ci || npm install
COPY web/ ./
RUN npm run build

FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PYTHONPATH=/app/src \
    CHROME_BIN=/usr/bin/chromium \
    MALLOC_ARENA_MAX=2 \
    OMP_NUM_THREADS=1 \
    OPENBLAS_NUM_THREADS=1 \
    MKL_NUM_THREADS=1 \
    NUMEXPR_NUM_THREADS=1 \
    LOKY_MAX_CPU_COUNT=1

RUN apt-get update && apt-get install -y --no-install-recommends \
    chromium \
    libexpat1 \
    libgl1 \
    libglib2.0-0 \
    libgomp1 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY requirements.txt ./
RUN pip install --no-cache-dir --upgrade pip && \
    pip install --no-cache-dir -r requirements.txt

COPY src/ ./src/
COPY models/ ./models/
COPY data/ ./data/
COPY testing/ ./testing/
COPY reports/ ./reports/
COPY --from=web-builder /build/web/dist ./web/dist

# Fail fast at Docker build time if torch/PyG/XGB/LGBM/FastAPI imports or OpenMP break
RUN python -c "import torch, xgboost, lightgbm, sklearn, scipy, rasterio, geopandas; assert hasattr(torch.jit, 'script'); from torch_geometric.nn import GATv2Conv, SAGEConv; from api.app import app; print('SARATHI_DOCKER_VERIFY_OK', torch.__version__, xgboost.__version__)"

EXPOSE 8091

CMD ["sh", "-c", "python -m uvicorn api.app:app --app-dir src --host 0.0.0.0 --port ${PORT:-8091}"]
