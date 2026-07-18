# Multi-stage build for the Typing Shark Spring Boot backend.
# Build context is server/. Cloud Build (or `docker build`) runs this — no local
# JDK required. Produces a slim JRE runtime image that honors Cloud Run's $PORT
# (Spring reads server.port=${PORT:8080}).

# ---- build ----
FROM eclipse-temurin:21-jdk AS build
WORKDIR /app
COPY . .
RUN ./gradlew --no-daemon clean bootJar

# ---- run ----
FROM eclipse-temurin:21-jre
WORKDIR /app
COPY --from=build /app/build/libs/*.jar app.jar
# Size the JVM heap to the container's memory limit (Cloud Run --memory).
ENV JAVA_OPTS="-XX:MaxRAMPercentage=75"
ENTRYPOINT ["sh", "-c", "java $JAVA_OPTS -jar app.jar"]
