plugins {
    java
}

group = "online.unisonmc"
version = "1.0.0"

repositories {
    mavenCentral()
    maven("https://repo.papermc.io/repository/maven-public/")
    maven("https://repo.extendedclip.com/releases/")
}

dependencies {
    // Paper 26.2 API; the server provides it at runtime.
    compileOnly("io.papermc.paper:paper-api:26.2.build.135-stable")
    // Optional: only used when PlaceholderAPI is installed.
    compileOnly("me.clip:placeholderapi:2.12.3")
}

java {
    toolchain.languageVersion.set(JavaLanguageVersion.of(25))
}

tasks.withType<JavaCompile>().configureEach {
    options.encoding = "UTF-8"
    options.release.set(25)
    options.compilerArgs.addAll(listOf("-Xlint:deprecation", "-Xlint:unchecked"))
}

tasks.processResources {
    val pluginVersion = project.version.toString() // read at configuration time
    inputs.property("version", pluginVersion)
    filteringCharset = "UTF-8"
    filesMatching("paper-plugin.yml") {
        expand("version" to pluginVersion)
    }
}

tasks.jar {
    archiveFileName.set("UnisonGuilds-${project.version}.jar")
}
