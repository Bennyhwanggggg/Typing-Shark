plugins {
    java
    id("org.springframework.boot") version "3.3.5"
    id("io.spring.dependency-management") version "1.1.7"
    id("jacoco")
    id("checkstyle")
    id("org.owasp.dependencycheck") version "10.0.4" apply false
}

// Apply OWASP Dependency-Check only when explicitly requested (e.g. nightly CI via -PrunOwasp=true).
// This avoids adding ~30 s to every local build and every PR run.
if (project.hasProperty("runOwasp")) {
    apply(plugin = "org.owasp.dependencycheck")
}

group = "com.typingshark"
version = "0.1.0-SNAPSHOT"

java {
    toolchain {
        languageVersion = JavaLanguageVersion.of(21)
    }
}

repositories {
    mavenCentral()
}

dependencies {
    implementation("org.springframework.boot:spring-boot-starter-web")
    implementation("org.springframework.boot:spring-boot-starter-websocket")
    implementation("org.springframework.boot:spring-boot-starter-validation")
    implementation("org.springframework.boot:spring-boot-starter-actuator")
    implementation("org.springdoc:springdoc-openapi-starter-webmvc-ui:2.6.0")
    testImplementation("org.springframework.boot:spring-boot-starter-test")
}

// ---------------------------------------------------------------------------
// JaCoCo — coverage report + enforcement
// ---------------------------------------------------------------------------
jacoco {
    toolVersion = "0.8.12"
}

tasks.withType<Test>().configureEach {
    useJUnitPlatform()
    finalizedBy(tasks.named("jacocoTestReport"))
}

tasks.named<JacocoReport>("jacocoTestReport") {
    reports {
        xml.required.set(true)
        html.required.set(true)
    }
}

tasks.named<JacocoCoverageVerification>("jacocoTestCoverageVerification") {
    violationRules {
        rule {
            limit {
                counter = "LINE"
                value = "COVEREDRATIO"
                // TODO: ratchet this up as test coverage grows; currently generous for bootstrap code
                minimum = "0.50".toBigDecimal()
            }
        }
    }
}

// ---------------------------------------------------------------------------
// Checkstyle — Google style baseline
// ---------------------------------------------------------------------------
checkstyle {
    toolVersion = "10.18.0"
    configFile = file("config/checkstyle/checkstyle.xml")
    // The suppressions file is referenced inside checkstyle.xml via
    // ${org.checkstyle.google.suppressionfilter.config}; pass the path here.
    configProperties = mapOf(
        "org.checkstyle.google.suppressionfilter.config" to
            file("config/checkstyle/suppressions.xml").absolutePath
    )
    isIgnoreFailures = false
    maxWarnings = 0
}
