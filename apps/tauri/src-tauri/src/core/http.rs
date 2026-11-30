use crate::core::auth::Secrets;
use reqwest::{Client, Method};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::HashMap;
use std::time::Duration;

#[derive(Debug, Clone, Deserialize)]
pub struct ApiRequest {
    pub method: String,
    pub path: String,
    #[serde(default)]
    pub query: Option<HashMap<String, String>>,
    #[serde(default)]
    pub body: Option<Value>,
    #[serde(default, alias = "idempotencyKey")]
    pub idempotency_key: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct ApiErrorBody {
    pub status: u16,
    pub code: String,
    pub message: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct ApiResponse {
    pub status: u16,
    pub ok: bool,
    pub data: Option<Value>,
    pub error: Option<ApiErrorBody>,
}

pub fn client(timeout_ms: u64) -> Client {
    Client::builder()
        .timeout(Duration::from_millis(timeout_ms))
        .build()
        .unwrap_or_else(|_| Client::new())
}

fn absolute(base: &str, path: &str) -> String {
    if path.starts_with("http://") || path.starts_with("https://") {
        return path.to_string();
    }
    let tail = path.trim_start_matches('/');
    // Callers use both `/api/v1/...` and `/api/...` paths; the base already
    // carries the API prefix, so strip it once to avoid a doubled prefix.
    let tail = tail.strip_prefix("api/v1/").unwrap_or(tail);
    let tail = tail.strip_prefix("api/").unwrap_or(tail);
    format!("{}/{}", base.trim_end_matches('/'), tail)
}

pub async fn perform(
    client: &Client,
    base: &str,
    request: &ApiRequest,
    access_token: Option<&str>,
) -> ApiResponse {
    let method =
        Method::from_bytes(request.method.to_uppercase().as_bytes()).unwrap_or(Method::GET);
    let mut builder = client.request(method, absolute(base, &request.path));
    if let Some(query) = &request.query {
        builder = builder.query(query);
    }
    if let Some(body) = &request.body {
        builder = builder.json(body);
    }
    if let Some(key) = &request.idempotency_key {
        builder = builder.header("Idempotency-Key", key);
    }
    if let Some(token) = access_token {
        builder = builder.bearer_auth(token);
    }
    let response = match builder.send().await {
        Ok(response) => response,
        Err(error) => {
            return ApiResponse {
                status: 0,
                ok: false,
                data: None,
                error: Some(ApiErrorBody {
                    status: 0,
                    code: "NETWORK".into(),
                    message: error.to_string(),
                }),
            }
        }
    };
    let status = response.status().as_u16();
    let text = response.text().await.unwrap_or_default();
    let data: Option<Value> = if text.is_empty() {
        None
    } else {
        serde_json::from_str(&text)
            .ok()
            .or_else(|| Some(Value::String(text.clone())))
    };
    if (200..300).contains(&status) {
        ApiResponse {
            status,
            ok: true,
            data,
            error: None,
        }
    } else {
        let message = data
            .as_ref()
            .and_then(|value| value.get("message").or_else(|| value.get("error")))
            .and_then(|value| value.as_str())
            .unwrap_or("Request failed")
            .to_string();
        ApiResponse {
            status,
            ok: false,
            data: None,
            error: Some(ApiErrorBody {
                status,
                code: format!("HTTP_{status}"),
                message,
            }),
        }
    }
}

/// Refreshes the session using the stored refresh token and persists the result.
pub async fn refresh_access(
    client: &Client,
    base: &str,
    secrets: &Secrets,
) -> Result<String, String> {
    let refresh = secrets.refresh_token().ok_or("no refresh token stored")?;
    let request = ApiRequest {
        method: "POST".into(),
        path: "/api/v1/auth/refresh".into(),
        query: None,
        body: Some(serde_json::json!({ "refreshToken": refresh })),
        idempotency_key: None,
    };
    let response = perform(client, base, &request, None).await;
    if !response.ok {
        return Err(response
            .error
            .map(|e| e.message)
            .unwrap_or_else(|| "refresh failed".to_string()));
    }
    let access = response
        .data
        .as_ref()
        .and_then(|value| {
            value
                .get("accessToken")
                .or_else(|| value.get("access_token"))
        })
        .and_then(|value| value.as_str())
        .ok_or("refresh response has no accessToken")?
        .to_string();
    let new_refresh = response
        .data
        .as_ref()
        .and_then(|value| {
            value
                .get("refreshToken")
                .or_else(|| value.get("refresh_token"))
        })
        .and_then(|value| value.as_str())
        .unwrap_or(&refresh)
        .to_string();
    secrets.set_tokens(&access, &new_refresh)?;
    Ok(access)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn builds_url_without_doubling_the_api_prefix() {
        assert_eq!(
            absolute("http://localhost:8000/api/v1", "/api/v1/auth/login"),
            "http://localhost:8000/api/v1/auth/login"
        );
        assert_eq!(
            absolute("http://localhost:8000/api/v1", "/api/auth/login"),
            "http://localhost:8000/api/v1/auth/login"
        );
        assert_eq!(
            absolute("http://localhost:8000/api/v1", "/auth/login"),
            "http://localhost:8000/api/v1/auth/login"
        );
    }
}
