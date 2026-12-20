# CASCADETWIN v2 — Upgraded AI & GNN Evaluation Report

**Evaluation Protocol:** Strictly isolated unseen cities (177,144 train / 41,040 val / 40,504 test node-scenarios; 74 engineered node features, 35 GNN-topology scenario features).

## 1. Node-Level Failure & Cascade Prediction (Unseen Cities)

| Model | Accuracy | Precision | Recall | F1 | ROC-AUC | PR-AUC | Cascade-Only ROC-AUC | Crit Recall | Brier | ms |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| LogisticRegression (Baseline) | 0.9302 | 0.9607 | 0.9358 | 0.9481 | 0.9826 | 0.9917 | 0.9645 | 0.9407 | 0.04918 | 10.84 |
| RandomForest | 0.9516 | 0.9658 | 0.9631 | 0.9644 | 0.9894 | 0.995 | 0.9781 | 0.9689 | 0.03706 | 123.12 |
| HistGradientBoosting | 0.9431 | 0.9622 | 0.9539 | 0.958 | 0.9878 | 0.9943 | 0.9748 | 0.9591 | 0.04164 | 557.82 |
| LightGBM | 0.9432 | 0.9623 | 0.9541 | 0.9582 | 0.9884 | 0.9946 | 0.9762 | 0.959 | 0.03999 | 55.72 |
| XGBoost | 0.9486 | 0.9668 | 0.9575 | 0.9621 | 0.9892 | 0.995 | 0.9778 | 0.9629 | 0.03804 | 55.22 |
| PyTorch Residual MLP | 0.9412 | 0.9594 | 0.954 | 0.9567 | 0.9862 | 0.9936 | 0.9717 | 0.9636 | 0.04305 | 33.89 |
| CascadeGNN-JK (5-Hop GATv2+SAGE) | 0.9723 | 0.9826 | 0.9767 | 0.9796 | 0.9967 | 0.9984 | 0.9932 | 0.9721 | 0.02346 | 99.57 |
| Meta-Stacked Calibrated Ensemble (5-Model) | 0.9727 | 0.9784 | 0.9815 | 0.98 | 0.9969 | 0.9985 | 0.9937 | 0.9775 | 0.02041 | 802.21 |

## 2. Scenario Aggregate Impact Regression (GNN-Topology Enriched)

| Target | Model | MAE | RMSE | R² |
|---|---|---:|---:|---:|
| People Affected | RidgeBaseline | 61055.71 | 117559.03 | 0.9419 |
| People Affected | RandomForestRegressor | 33107.36 | 102345.11 | 0.9559 |
| People Affected | HistGBRegressor | 31991.53 | 100221.41 | 0.9577 |
| People Affected | LightGBMRegressor | 33877.76 | 99817.61 | 0.9581 |
| People Affected | XGBRegressor | 33787.86 | 99088.62 | 0.9587 |
| People Affected | GNN+Topology Ensemble Regressor | 32316.08 | 99468.9 | 0.9584 |
| Service Disruption (%) | RidgeBaseline | 3.28 | 9.15 | 0.9306 |
| Service Disruption (%) | RandomForestRegressor | 2.94 | 9.11 | 0.9313 |
| Service Disruption (%) | HistGBRegressor | 2.89 | 9.09 | 0.9316 |
| Service Disruption (%) | LightGBMRegressor | 2.91 | 9.08 | 0.9317 |
| Service Disruption (%) | XGBRegressor | 2.94 | 9.06 | 0.9321 |
| Service Disruption (%) | GNN+Topology Ensemble Regressor | 2.88 | 9.01 | 0.9327 |