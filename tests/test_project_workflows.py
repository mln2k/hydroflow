"""Проверки архива, копирования, системных прав и отчёта."""
from io import BytesIO

from openpyxl import load_workbook

from hydroflow import services as s
from hydroflow.db import transaction
from test_application import HTTPFixture


class WorkflowTests(HTTPFixture):
    def test_archive_delete_and_restore(self):
        with transaction(self.url) as db:
            rid = self.create_req(db)
            self.create_task(db, requirement_id=rid)
        root = f'/projects/{self.pid}'
        self.login()
        self.assertEqual(self.request(root, 'DELETE', {})[0], 409)
        self.assertEqual(self.request(root+'/archive', 'PATCH', {'archived': True})[0], 200)
        self.assertTrue(self.request(root)[1]['archived_at'])
        self.assertEqual(self.request(root+'/tasks', 'POST', {'title': 'Задача'})[0], 409)
        self.login('PM')
        self.assertEqual(self.request(root, 'DELETE', {})[0], 403)
        self.assertEqual(self.request(root+'/archive', 'PATCH', {'archived': False})[0], 200)
        self.assertIsNone(self.request(root)[1]['archived_at'])
        self.assertEqual(self.request(root+'/archive', 'PATCH', {'archived': True})[0], 200)
        self.login()
        self.assertEqual(self.request(root, 'DELETE', {})[0], 200)
        self.assertEqual(self.request(root)[0], 404)

    def test_copy_keeps_relationships_and_current_attachment(self):
        with transaction(self.url) as db:
            rid = self.create_req(db)
            sid = s.save_entity(db, self.admin, self.pid, 'stages',
                                dict(title='Этап', start_date='2026-01-02', end_date='2026-01-03'))
            tid = self.create_task(db, stage_id=sid, requirement_id=rid, planned_end='2026-01-04')
            did = s.save_entity(db, self.admin, self.pid, 'documents',
                                dict(title='Документ', filename='a.txt', file_base64='YQ=='))
        self.login()
        root = f'/projects/{self.pid}'
        data = dict(name='Копия', start_date='2026-03-01', end_date='2026-03-31', user_ids=[self.users['DEV']['id']])
        status, response, _ = self.request(root+'/copy', 'POST', data)
        self.assertEqual(status, 201, response)
        copy = f"/projects/{response['id']}"
        detail = self.request(copy)[1]
        task = detail['tasks'][0]
        self.assertNotEqual(task['id'], tid)
        self.assertNotEqual(task['requirement_id'], rid)
        self.assertNotEqual(task['stage_id'], sid)
        self.assertEqual(task['requirement_id'], detail['requirements'][0]['id'])
        self.assertEqual(task['stage_id'], detail['stages'][0]['id'])
        self.assertEqual(task['planned_end'], '2026-03-04')
        document = detail['documents'][0]
        self.assertNotEqual(document['id'], did)
        self.assertEqual(self.request(copy+f"/documents/{document['id']}")[1]['file_base64'], 'YQ==')
        status, response, _ = self.request(copy+'/import', 'POST',
                                           dict(source_project_id=self.pid, entity='requirements', ids=[rid]))
        self.assertEqual(status, 201, response)
        codes = [row['code'] for row in self.request(copy)[1]['requirements']]
        self.assertEqual(codes, ['REQ-1', 'REQ-1-2'])
        self.login('DEV')
        self.assertEqual(self.request(copy+'/import', 'POST',
                                     dict(source_project_id=self.pid, entity='requirements', ids=[rid]))[0], 403)

    def test_permissions_and_status_comment(self):
        uid = self.users['DEV']['id']
        with transaction(self.url) as db:
            rid = self.create_req(db)
        self.login('DEV')
        path = f'/projects/{self.pid}/requirements/{rid}'
        self.assertEqual(self.request(path, 'PATCH', dict(status='review', version=1, reason='Проверить'))[0], 403)
        self.login()
        self.assertEqual(self.request(f'/users/{uid}', 'PATCH', {'permissions': {'requirements': True}})[0], 200)
        self.login('DEV')
        self.assertEqual(self.request(path, 'PATCH', dict(status='review', version=1))[0], 400)
        self.assertEqual(self.request(path, 'PATCH', dict(status='review', version=1, reason='Проверить'))[0], 200)
        self.assertEqual(self.request(path+'/versions')[1][0]['reason'], 'Проверить')

    def test_assignment_on_create_and_valid_xlsx_report(self):
        import http.client

        self.login()
        root = f'/projects/{self.pid}'
        status, body, _ = self.request(root+'/tasks', 'POST',
                                      dict(title='=1+1', user_ids=[self.users['DEV']['id']]))
        self.assertEqual(status, 201, body)
        self.assertEqual(self.request(root)[1]['tasks'][0]['assignee_ids'], [self.users['DEV']['id']])
        self.assertEqual(self.request(root+'/tasks', 'POST',
                                     dict(title='Несохранённая', user_ids=[self.users['VIEWER']['id']]))[0], 400)
        self.assertEqual(len(self.request(root)[1]['tasks']), 1)
        conn = http.client.HTTPConnection('127.0.0.1', self.port, timeout=10)
        try:
            conn.request('GET', '/api'+root+'/report.xlsx', headers={'Cookie': self.cookie})
            response = conn.getresponse()
            self.assertEqual(response.status, 200)
            book = load_workbook(BytesIO(response.read()))
        finally:
            conn.close()
        self.assertEqual(book.sheetnames, ['Обзор', 'Задачи'])
        self.assertEqual(book['Задачи']['B2'].value, '=1+1')
        self.assertEqual(book['Задачи']['B2'].data_type, 's')

    def test_account_policy_and_admin_edit(self):
        self.login()
        account = dict(email='ivan@example.ru', full_name='Иван Иванов', role='DEV', password='Password1!New')
        for change in (dict(full_name='Ivan Ivanov'), dict(email='ivan@example.com'), dict(password='Password1234')):
            self.assertEqual(self.request('/users', 'POST', {**account, **change})[0], 400)
        status, response, _ = self.request('/users', 'POST', account)
        self.assertEqual(status, 201, response)
        path = f"/users/{response['id']}"
        self.assertEqual(self.request(path, 'PATCH', {'full_name': 'Пётр Петров', 'password': 'Reset1234!Pass'})[0], 200)
        self.assertEqual(self.request('/login', 'POST', dict(email=account['email'], password='Reset1234!Pass'))[0], 200)
