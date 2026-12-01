import pytest

from app.routers.species import invalidate_species_cache


@pytest.fixture(autouse=True)
def fresh_species_cache():
    """The library list is cached in-process; start every test without it."""
    invalidate_species_cache()
    yield
    invalidate_species_cache()
