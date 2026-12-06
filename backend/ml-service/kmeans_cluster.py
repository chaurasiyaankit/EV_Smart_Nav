# Python ML Service
# K-Means Clustering for Charger Placement Optimization

import numpy as np
from sklearn.cluster import KMeans
import json

def run_kmeans_clustering(points_data, k_clusters=5):
    """
    Groups registered EV coordinate points to locate target grid centroids.
    
    Parameters:
    - points_data: List of dicts containing {'lat': float, 'lng': float}
    - k_clusters: Number of underserved clusters to identify (default: 5)
    """
    print(f"Initializing K-Means with K={k_clusters} clusters...")
    
    # Extract coordinate vectors
    coords = np.array([[p['lng'], p['lat']] for p in points_data])
    
    # Fit model
    kmeans = KMeans(n_clusters=k_clusters, random_state=42, n_init=10)
    kmeans.fit(coords)
    
    # Locate centers
    centroids = kmeans.cluster_centers_
    labels = kmeans.labels_
    
    results = []
    for idx, center in enumerate(centroids):
        # Calculate cluster density count
        cluster_size = int(np.sum(labels == idx))
        results.append({
            "cluster_rank": idx + 1,
            "centroid": {"lat": float(center[1]), "lng": float(center[0])},
            "density_weight": cluster_size
        })
        
    print("Clustering converged successfully.")
    return results

if __name__ == "__main__":
    # Test coordinates representing high EV registrations
    sample_points = [
        {"lat": 19.0543, "lng": 72.8402},
        {"lat": 19.0601, "lng": 72.8450},
        {"lat": 18.5521, "lng": 73.9482},
        {"lat": 18.5600, "lng": 73.9510},
        {"lat": 12.9719, "lng": 77.6412},
        {"lat": 12.9800, "lng": 77.6500}
    ]
    centroids = run_kmeans_clustering(sample_points, k_clusters=3)
    print(json.dumps(centroids, indent=2))
