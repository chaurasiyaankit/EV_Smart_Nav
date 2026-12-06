export interface PublicHealthStatus {
  status: string;
  part1_ready: boolean;
  part2_ready: boolean;
  energy_model_loaded: boolean;
  model_version?: string | null;
  graphhopper_configured: boolean;
  supabase_configured: boolean;
}

