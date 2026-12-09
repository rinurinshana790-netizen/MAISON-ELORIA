from rest_framework.views import exception_handler


def consistent_exception_handler(exc, context):
    response = exception_handler(exc, context)
    if response is None:
        return response

    original = response.data
    if isinstance(original, dict) and 'detail' in original:
        detail = str(original['detail'])
    elif isinstance(original, dict):
        parts = []
        for field, messages in original.items():
            values = messages if isinstance(messages, (list, tuple)) else [messages]
            parts.extend(f'{field}: {message}' for message in values)
        detail = ' '.join(parts) or 'The request could not be completed.'
    else:
        detail = str(original)
    response.data = {'detail': detail, 'errors': original}
    return response
