package com.ecommerce.config;

import com.ecommerce.controller.AuthController;
import com.ecommerce.service.AuthService;
import jakarta.servlet.ServletException;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.web.csrf.CsrfFilter;
import org.springframework.security.web.csrf.CsrfToken;

import java.io.IOException;
import java.util.Objects;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.mock;

class SecurityConfigTest {
    private static final String COOKIE = "ECOMFLOW-CSRF";
    private final CsrfFilter filter = new CsrfFilter(SecurityConfig.csrfTokens("https://shop.example.org"));

    @Test
    void missingCsrfBlocksPublicLoginAndAuthenticatedWrites() throws ServletException, IOException {
        for (String method : new String[]{"POST", "PUT", "DELETE"}) {
            boolean login = "POST".equals(method);
            var request = new MockHttpServletRequest(method, login ? "/api/v1/auth/login" : "/api/v1/users/me");
            if (!login) {
                request.addHeader(HttpHeaders.AUTHORIZATION, "Bearer example");
            }
            var response = new MockHttpServletResponse();
            var chain = new MockFilterChain();
            filter.doFilter(request, response, chain);
            assertEquals(403, response.getStatus());
            assertNull(chain.getRequest());
        }
    }

    @Test
    void csrfEndpointReturnsMaskedTokenAndSecureCookie() throws ServletException, IOException {
        var read = new MockHttpServletRequest("GET", "/api/v1/auth/csrf");
        var response = new MockHttpServletResponse();
        filter.doFilter(read, response, new MockFilterChain());
        var csrf = (CsrfToken) read.getAttribute(CsrfToken.class.getName());
        var result = new AuthController(mock(AuthService.class)).csrf(csrf);
        assertEquals("no-store", result.getHeaders().getCacheControl());
        String token = Objects.requireNonNull(result.getBody()).get("token");
        var cookie = Objects.requireNonNull(response.getCookie(COOKIE));
        assertTrue(cookie.isHttpOnly());
        assertTrue(cookie.getSecure());
        assertNotEquals(cookie.getValue(), token);
        var write = new MockHttpServletRequest("POST", "/api/v1/auth/login");
        write.setCookies(cookie);
        write.addHeader("X-XSRF-TOKEN", token);
        var chain = new MockFilterChain();
        filter.doFilter(write, new MockHttpServletResponse(), chain);
        assertSame(write, chain.getRequest());
    }

    @Test
    void localHttpCookieIsHttpOnlyAndSameSite() {
        var repository = SecurityConfig.csrfTokens("http://localhost:8082");
        var request = new MockHttpServletRequest();
        var response = new MockHttpServletResponse();
        repository.saveToken(repository.generateToken(request), request, response);
        var cookie = Objects.requireNonNull(response.getCookie(COOKIE));
        assertTrue(cookie.isHttpOnly());
        assertFalse(cookie.getSecure());
        assertTrue(Objects.requireNonNull(response.getHeader(HttpHeaders.SET_COOKIE)).contains("SameSite=Strict"));
    }
}
