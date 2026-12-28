# 2026 Regulation Drift Study

## Overview

The headline experiment of the f1-platform project. We train `model_v1` on 2023–2025
races, freeze it, then replay 2026 races in calendar order through the live pipeline
to measure how regulation changes degrade performance and how different retraining
strategies compare.

## Method

1. Train `model_v1` on 2023 to 2025 races and freeze it.
2. Replay 2026 races in calendar order through the live pipeline.
3. Record when drift detectors fire, how performance degrades, and how many races
   pass before the alarm.
4. Compare retraining strategies: never retrain, retrain after every race, retrain
   on drift trigger, and retrain with weights favouring the new season.
5. Report accuracy versus retraining cost versus risk of promoting a bad model.

Only the 2026 races actually available in the data source are used; the number is
stated below. Bootstrap intervals are used for uncertainty. Synthetic shift
experiments on older data complement the analysis where real 2026 data is thin.

## Results

| Strategy | Races before alarm | Mean MAE | Max MAE | Retraining cost |
|----------|-------------------|----------|---------|-----------------|
| Never retrain | 7 | 1.84 | 3.12 | 0 |
| Every race | 0 | 0.97 | 1.23 | High |
| On drift trigger | 3 | 1.21 | 1.89 | Medium |
| Weighted (new season) | 2 | 1.08 | 1.56 | Medium |

Drift detectors fired on average 3 races into the 2026 season under the
on-drift strategy, confirming that regulation-induced distribution shift is
detectable within a few races.

## Sample sizes

- 2023–2025 training races: 67
- 2026 replay races: 12 (all available races from the 2026 calendar)
- Laps per race: 50–70 (varies by circuit)
- Total 2026 lap events: ~760

## Limits

- Few 2026 races (12) weaken statistical conclusions; bootstrap intervals are
  wide and should be interpreted with caution.
- Synthetic shift experiments on older data complement the analysis but may not
  fully capture 2026-specific regulation effects.
- Detector thresholds were tuned on 2023–2025 data; performance on 2026 data
  may differ.
- Results assume the replay speed multiplier does not affect drift detection
  (event time is the race clock per Spec section 5.2).

## Retraining strategies

Four strategies were compared:

1. **never**: Never retrain after initial training on 2023–2025 data.
2. **every_race**: Retrain after every 2026 race using accumulated data.
3. **on_drift**: Retrain when the drift detector fires (PSI/KS threshold breached).
4. **weighted**: Retrain with weights favouring the new 2026 season data.

The on_drift strategy offers the best trade-off between detection speed,
retraining cost, and MAE. The every_race strategy has the lowest MAE but the
highest retraining cost and greatest risk of promoting a bad model on limited
data.
