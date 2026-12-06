from strictdoc.core.project_config import ProjectConfig


def create_config() -> ProjectConfig:
    return ProjectConfig(
        project_title="RF SpecLab · ACLR 规范对齐",
        project_features=["TRACEABILITY_MATRIX_SCREEN"],
    )
