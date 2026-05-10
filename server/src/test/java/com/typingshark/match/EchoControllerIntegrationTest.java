package com.typingshark.match;

import com.typingshark.match.dto.EchoMessage;
import com.typingshark.match.dto.EchoResponse;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.messaging.converter.MappingJackson2MessageConverter;
import org.springframework.messaging.simp.stomp.*;
import org.springframework.web.socket.client.standard.StandardWebSocketClient;
import org.springframework.web.socket.messaging.WebSocketStompClient;

import java.lang.reflect.Type;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class EchoControllerIntegrationTest {

    @LocalServerPort
    private int port;

    @Test
    void echo_sendsMessageAndReceivesResponse() throws Exception {
        WebSocketStompClient stompClient = new WebSocketStompClient(new StandardWebSocketClient());
        stompClient.setMessageConverter(new MappingJackson2MessageConverter());

        BlockingQueue<EchoResponse> queue = new LinkedBlockingQueue<>();

        StompSessionHandler sessionHandler = new StompSessionHandlerAdapter() {
            @Override
            public void afterConnected(StompSession session, StompHeaders connectedHeaders) {
                session.subscribe("/topic/echo", new StompFrameHandler() {
                    @Override
                    public Type getPayloadType(StompHeaders headers) {
                        return EchoResponse.class;
                    }

                    @Override
                    public void handleFrame(StompHeaders headers, Object payload) {
                        queue.offer((EchoResponse) payload);
                    }
                });
                session.send("/app/echo", new EchoMessage("hello"));
            }
        };

        long sentAt = System.currentTimeMillis();
        stompClient.connectAsync("ws://localhost:" + port + "/ws", sessionHandler);

        EchoResponse response = queue.poll(5, TimeUnit.SECONDS);
        assertThat(response).isNotNull();
        assertThat(response.text()).isEqualTo("hello");
        // Server stamps with System.currentTimeMillis() inside @MessageMapping; assert the
        // timestamp lies within a generous 10-second window from when we initiated the send.
        assertThat(response.serverTimestamp())
                .isBetween(sentAt - 1_000L, sentAt + 10_000L);
    }
}
