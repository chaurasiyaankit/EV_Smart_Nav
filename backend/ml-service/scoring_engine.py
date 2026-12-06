# Python ML Service
# Weighted Placement Scoring Engine for Candidate Charging Sites

import numpy as np

def score_candidate_locations(candidates, weights):
    """
    Ranks potential coordinates based on weighted criteria indices.
    
    Parameters:
    - candidates: List of dicts representing locations:
      [{'name': str, 'traffic': 0-100, 'ev_density': 0-100, 'population': 0-100, 'competitor_dist': 0-100}]
    - weights: Dict containing weights for each index:
      {'traffic': float, 'ev_density': float, 'population': float, 'competitor_dist': float}
    """
    print("Initializing Scoring Engine...")
    
    # Extract weights
    w_t = weights.get('traffic', 1.0)
    w_ev = weights.get('ev_density', 1.0)
    w_p = weights.get('population', 1.0)
    w_d = weights.get('competitor_dist', 1.0)
    total_w = w_t + w_ev + w_p + w_d or 1.0
    
    scored_list = []
    for c in candidates:
        # Linear combinations normalized score
        raw_score = (
            c['traffic'] * w_t +
            c['ev_density'] * w_ev +
            c['population'] * w_p +
            c['competitor_dist'] * w_d
        ) / total_w
        
        # Estimate Cost (Lakhs) and ROI (%) based on weights
        projected_roi = (c['traffic'] * w_t * 1.5 + c['ev_density'] * w_ev * 1.2) / (w_t + w_ev) * 0.25
        estimated_cost = (c['population'] * w_p * 2.0 + c['competitor_dist'] * w_d) / (w_p + w_d) * 0.5 + 15
        
        scored_list.append({
            "name": c['name'],
            "score": round(raw_score, 1),
            "roi_pct": round(projected_roi, 1),
            "cost_lakhs": round(estimated_cost, 1)
        })
        
    # Sort descending based on AI score
    scored_list.sort(key=lambda x: x['score'], reverse=True)
    
    print("Scoring calculation complete. Ranks assigned.")
    return scored_list

if __name__ == "__main__":
    candidates = [
        {"name": "Bandra Expressway Junction", "traffic": 95, "ev_density": 90, "population": 88, "competitor_dist": 92},
        {"name": "Kharadi IT Sector-3", "traffic": 88, "ev_density": 95, "population": 80, "competitor_dist": 85}
    ]
    weights = {"traffic": 8, "ev_density": 9, "population": 6, "competitor_dist": 7}
    
    ranked = score_candidate_locations(candidates, weights)
    print(ranked)
