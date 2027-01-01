package com.ecommerce.config;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.mock.web.MockHttpServletRequest;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class SecurityConfigTest {
    private static MockHttpServletRequest request(String method, String path) {
        MockHttpServletRequest request = new MockHttpServletRequest(method, path);
        request.setServletPath(path);
        return request;
    }

    @Test
    void onlyJsonPostCanUseThePublicAuthenticationException() {
        for (String path : new String[]{"/api/v1/auth/login", "/api/v1/auth/register"}) {
            MockHttpServletRequest req = request("POST", path);
            assertFalse(SecurityConfig.usesExplicitApiCredentials(req));
            req.setContentType("text/plain");
            assertFalse(SecurityConfig.usesExplicitApiCredentials(req));
            req.setContentType("application/json; charset=UTF-8");
            assertTrue(SecurityConfig.usesExplicitApiCredentials(req));
            req.setMethod("PUT");
            assertFalse(SecurityConfig.usesExplicitApiCredentials(req));
        }
    }

    @Test
    void apiWriteRequiresAnExplicitBearerHeaderForTheException() {
        MockHttpServletRequest req = request("PUT", "/api/v1/users/me");
        req.setContentType("application/json");
        assertFalse(SecurityConfig.usesExplicitApiCredentials(req));
        for (String header : new String[]{"Basic example", "Bearer ", "Bearer    "}) {
            req.removeHeader(HttpHeaders.AUTHORIZATION);
            req.addHeader(HttpHeaders.AUTHORIZATION, header);
            assertFalse(SecurityConfig.usesExplicitApiCredentials(req));
        }
        req.removeHeader(HttpHeaders.AUTHORIZATION);
        req.addHeader(HttpHeaders.AUTHORIZATION, "Bearer example");
        assertTrue(SecurityConfig.usesExplicitApiCredentials(req));
    }

    @Test
    void noBlanketExceptionForOtherRoutes() {
        MockHttpServletRequest outsideApi = request("POST", "/logout");
        outsideApi.addHeader(HttpHeaders.AUTHORIZATION, "Bearer example");
        assertFalse(SecurityConfig.usesExplicitApiCredentials(outsideApi));
        MockHttpServletRequest other = request("POST", "/api/v1/auth/other");
        other.setContentType("application/json");
        assertFalse(SecurityConfig.usesExplicitApiCredentials(other));
    }
}
