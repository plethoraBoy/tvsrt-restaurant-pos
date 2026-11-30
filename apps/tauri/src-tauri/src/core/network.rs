use std::time::Duration;

pub async fn reachable(api_base: &str, timeout_ms: u64) -> bool {
    let url = format!("{}/health", api_base.trim_end_matches('/'));
    let client = match reqwest::Client::builder()
        .timeout(Duration::from_millis(timeout_ms))
        .build()
    {
        Ok(client) => client,
        Err(_) => return false,
    };
    match client.get(url).send().await {
        Ok(response) => response.status().is_success(),
        Err(_) => false,
    }
}
